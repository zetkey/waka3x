import { Chart, registerables, type ChartDataset, type ChartOptions, type ChartConfiguration } from "chart.js";
import zoomPlugin from "chartjs-plugin-zoom";
import { $$ } from "../lib/dom";
import { chartPalette, chartThemeColors, isDarkTheme, onThemeChange } from "../lib/theme";
import { formatClock, formatShortDate } from "../lib/format";
import { buildSummaryUrl, canShift, INTERVAL_SHORTCUTS, shiftedRange } from "../lib/timeRange";
import { timelineSeries, topItems, type HourlyProject, type TimelineDay } from "../lib/summaryData";

Chart.register(...registerables, zoomPlugin);

export interface SummaryItem {
  key: string;
  total: number;
}

export interface SummaryPayload {
  userId: string;
  hasData: boolean;
  isProjectDetails: boolean;
  projectFilter: string;
  rawQuery: string;
  projects: SummaryItem[];
  operatingSystems: SummaryItem[];
  editors: SummaryItem[];
  languages: SummaryItem[];
  machines: SummaryItem[];
  labels: SummaryItem[];
  categories: SummaryItem[];
  branches: SummaryItem[];
  entities: SummaryItem[];
  timelineStats: TimelineDay[];
  hourlyBreakdown: HourlyProject[];
  hourlyBreakdownFromTime: string;
  hourlyBreakdownToTime: string;
  availableProjectNames: string[];
  availableLanguageNames: string[];
  availableMachineNames: string[];
  availableLabelNames: string[];
  availableCategoryNames: string[];
  editorColors: Record<string, string>;
  languageColors: Record<string, string>;
  osColors: Record<string, string>;
  avatarUrl: string;
}

type ChartKey =
  | "projects"
  | "branches"
  | "entities"
  | "languages"
  | "editors"
  | "operatingSystems"
  | "machines"
  | "labels"
  | "categories"
  | "timeline"
  | "hourly";

const charts = new Map<ChartKey, Chart>();

function truncateLabel(value: string, max = 28): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function hashHue(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

function deterministicColor(seed: string): string {
  return `hsl(${hashHue(seed)} 70% 55%)`;
}

function colorful(vibrant: boolean, palette: string[], index: number, seed: string): string {
  return vibrant ? deterministicColor(seed) : palette[index % palette.length];
}

function itemColorMap(items: SummaryItem[], palette: string[], vibrant: boolean, known?: Record<string, string>): string[] {
  return items.map((item, i) => {
    if (known) {
      const match = known[item.key.toLowerCase()];
      if (match) return match;
    }
    return colorful(vibrant, palette, i, item.key);
  });
}

function isVibrant(): boolean {
  try {
    return localStorage.getItem("wakapi_vibrant_colors") === "true";
  } catch {
    return false;
  }
}

function setChartEmpty(key: ChartKey, empty: boolean): void {
  const canvas = document.querySelector<HTMLCanvasElement>(`canvas[data-chart="${key}"]`);
  const emptyEl = document.querySelector<HTMLElement>(`[data-empty="${key}"]`);
  const wrap = canvas?.closest<HTMLElement>(".ui-chart-canvas");
  if (emptyEl) emptyEl.classList.toggle("hidden", !empty);
  if (wrap) wrap.classList.toggle("hidden", empty);
}

function hasListData(items: SummaryItem[]): boolean {
  return items.length > 0 && items.some((item) => item.total > 0);
}

function hasTimelineData(timeline: TimelineDay[]): boolean {
  return timeline.length > 0 && timeline.some((day) => day.projects.some((project) => project.duration > 0));
}

function hasHourlyData(hourly: HourlyProject[]): boolean {
  return hourly.length > 0 && hourly.some((group) => group.items.some((item) => item.duration > 0));
}

function renderCharts(payload: SummaryPayload): void {
  const palette = chartPalette();
  const colors = chartThemeColors();
  const vibrant = isVibrant();
  Chart.defaults.color = colors.text;
  Chart.defaults.borderColor = colors.grid;
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;

  const listKeys: Record<string, { items: SummaryItem[]; known?: Record<string, string>; horizontal?: boolean; doughnut?: boolean }> = {
    projects: { items: payload.projects ?? [], horizontal: true },
    branches: { items: payload.branches ?? [], doughnut: true },
    entities: { items: payload.entities ?? [], doughnut: true },
    languages: { items: payload.languages, known: payload.languageColors, doughnut: true },
    editors: { items: payload.editors, known: payload.editorColors, doughnut: true },
    operatingSystems: { items: payload.operatingSystems, known: payload.osColors, doughnut: true },
    machines: { items: payload.machines, doughnut: true },
    labels: { items: payload.labels, doughnut: true },
    categories: { items: payload.categories, doughnut: true },
  };

  const keys: ChartKey[] = ["projects", "branches", "entities", "languages", "editors", "operatingSystems", "machines", "labels", "categories", "timeline", "hourly"];
  keys.forEach((key) => {
    const canvas = document.querySelector<HTMLCanvasElement>(`canvas[data-chart="${key}"]`);
    if (!canvas) return;
    const topInput = document.querySelector<HTMLInputElement>(`input[data-top-n="${key}"]`);
    const existing = charts.get(key);
    if (existing) existing.destroy();
    charts.delete(key);

    let empty = true;
    if (key === "timeline") {
      empty = !hasTimelineData(payload.timelineStats);
    } else if (key === "hourly") {
      empty = !hasHourlyData(payload.hourlyBreakdown);
    } else {
      const spec = listKeys[key];
      empty = !spec || !hasListData(spec.items);
    }
    setChartEmpty(key, empty);
    if (empty) return;

    if (key === "timeline") {
      renderTimelineChart(canvas, payload, palette, vibrant, topInput);
    } else if (key === "hourly") {
      renderHourlyChart(canvas, payload, palette, colors, vibrant);
    } else {
      const spec = listKeys[key];
      const n = topInput ? Math.max(1, Number(topInput.value) || 10) : 10;
      const items = topItems(spec.items, n);
      if (spec.horizontal) {
        renderProjectsChart(canvas, items, palette, vibrant);
      } else {
        renderDoughnutChart(canvas, items, palette, vibrant, spec.known);
      }
    }
  });
}

function renderProjectsChart(canvas: HTMLCanvasElement, items: SummaryItem[], palette: string[], vibrant: boolean): void {
  const colors = itemColorMap(items, palette, vibrant);
  const config: ChartConfiguration<"bar"> = {
    type: "bar",
    data: {
      labels: items.map((item) => truncateLabel(item.key)),
      datasets: [
        {
          label: "Projects",
          data: items.map((item) => item.total),
          backgroundColor: colors,
          hoverBackgroundColor: colors,
          borderRadius: 6,
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: () => "Total Time",
            label: (ctx) => `${items[ctx.dataIndex]?.key ?? ""}: ${formatClock(Number(ctx.raw))}`,
            footer: () => "Click for details",
          },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { callback: (value) => formatClock(Number(value)) },
          grid: { color: chartThemeColors().grid },
        },
        y: {
          ticks: { color: chartThemeColors().text },
          grid: { display: false },
        },
      },
      onClick: (_event, elements) => {
        const index = elements[0]?.index;
        if (index === undefined) return;
        const key = items[index]?.key;
        if (!key) return;
        const params = buildSummaryUrl(new URLSearchParams(window.location.search), {
          filters: { project: key === "unknown" ? "-" : key },
        });
        window.location.href = `summary?${params.toString()}`;
      },
      onHover: (event, elements) => {
        if (event.native?.target instanceof HTMLElement) {
          event.native.target.style.cursor = elements.length ? "pointer" : "default";
        }
      },
    },
  };
  charts.set("projects", new Chart(canvas, config));
}

function renderDoughnutChart(
  canvas: HTMLCanvasElement,
  items: SummaryItem[],
  palette: string[],
  vibrant: boolean,
  known?: Record<string, string>,
): void {
  const colors = itemColorMap(items, palette, vibrant, known);
  const key = (canvas.dataset.chart ?? "chart") as ChartKey;
  const config: ChartConfiguration<"doughnut"> = {
    type: "doughnut",
    data: {
      labels: items.map((item) => truncateLabel(item.key, 22)),
      datasets: [
        {
          label: "Total Time",
          data: items.map((item) => item.total),
          backgroundColor: colors,
          hoverBackgroundColor: colors,
          borderWidth: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "55%",
      plugins: {
        legend: {
          position: "right",
          labels: { boxWidth: 12, boxHeight: 12, usePointStyle: true, color: chartThemeColors().text },
        },
        tooltip: {
          callbacks: {
            title: () => "Total Time",
            label: (ctx) => {
              const raw = Number(ctx.raw);
              const label = items[ctx.dataIndex]?.key ?? ctx.label;
              return ` ${label}: ${formatClock(raw)}`;
            },
          },
        },
      },
    },
  };
  charts.set(key, new Chart(canvas, config));
}

function renderTimelineChart(
  canvas: HTMLCanvasElement,
  payload: SummaryPayload,
  palette: string[],
  vibrant: boolean,
  topInput: HTMLInputElement | null,
): void {
  const timeline = payload.timelineStats;
  const { labels, series } = timelineSeries(timeline);
  const n = topInput ? Math.max(1, Number(topInput.value) || 10) : 10;
  const limited = topItems(series, n);
  const config: ChartConfiguration<"bar"> = {
    type: "bar",
    data: {
      labels: labels.map(formatShortDate),
      datasets: limited.map((s, i) => ({
        label: s.name,
        data: s.data,
        backgroundColor: colorful(vibrant, palette, i, s.name),
        barPercentage: 1.0,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { stacked: true, grid: { display: false }, ticks: { color: chartThemeColors().text } },
        y: {
          stacked: true,
          ticks: { callback: (value) => formatClock(Number(value)), color: chartThemeColors().text },
          grid: { color: chartThemeColors().grid },
        },
      },
      plugins: {
        legend: {
          position: "right",
          labels: { boxWidth: 12, boxHeight: 12, usePointStyle: true, color: chartThemeColors().text },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatClock(Number(ctx.raw))}`,
          },
        },
      },
    },
  };
  charts.set("timeline", new Chart(canvas, config));
}

function renderHourlyChart(
  canvas: HTMLCanvasElement,
  payload: SummaryPayload,
  palette: string[],
  colors: { text: string; grid: string },
  vibrant: boolean,
): void {
  const hourly = payload.hourlyBreakdown;
  const projects = hourly.map((group) => group.project);
  const min = Date.parse(payload.hourlyBreakdownFromTime);
  const max = Date.parse(payload.hourlyBreakdownToTime);

  const datasets = hourly.flatMap((group, groupIndex) => {
    const color = colorful(vibrant, palette, groupIndex, group.project);
    return group.items.map((item) => {
      const startMs = Date.parse(item.from_time);
      const durationMs = Math.max(0, item.duration / 1e6);
      const endMs = startMs + durationMs;
      const data: ([number, number] | null)[] = projects.map(() => null);
      data[groupIndex] = [startMs, endMs];
      return {
        label: item.entity || group.project,
        data,
        backgroundColor: color,
        stack: group.project,
        skipNull: true,
        meta: { start: startMs, end: endMs, duration: item.duration },
      };
    });
  });

  const config: ChartConfiguration<"bar"> = {
    type: "bar",
    data: {
      labels: projects,
      datasets: datasets as ChartDataset<"bar", ([number, number] | null)[]>[],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          stacked: true,
          min: Number.isFinite(min) ? min : undefined,
          max: Number.isFinite(max) ? max : undefined,
          ticks: {
            stepSize: 60 * 60 * 1000,
            callback: (value) => new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" }).format(new Date(Number(value))),
            color: colors.text,
          },
          grid: { color: colors.grid },
        },
        y: {
          stacked: true,
          ticks: { color: colors.text },
          grid: { display: false },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const meta = (ctx.dataset as unknown as { meta?: { start: number; end: number; duration: number } }).meta;
              if (!meta) return ctx.dataset.label ?? "";
              const start = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" }).format(new Date(meta.start));
              const end = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" }).format(new Date(meta.end));
              return `${ctx.dataset.label}: ${start} – ${end} (${formatClock(meta.duration / 1e9)})`;
            },
          },
        },
        zoom: {
          pan: { enabled: true, mode: "x" },
          zoom: {
            wheel: { enabled: true, modifierKey: "ctrl" },
            pinch: { enabled: true },
            mode: "x",
          },
          limits: { x: { min: "original", max: "original" } },
        },
      },
    } as ChartOptions<"bar">,
  };
  charts.set("hourly", new Chart(canvas, config));
}

function initTimePicker(): void {
  const picker = document.getElementById("ui-timepicker");
  if (!picker) return;
  const from = picker.dataset.from ?? "";
  const to = picker.dataset.to ?? "";
  const params = new URLSearchParams(window.location.search);
  const interval = params.get("interval") || params.get("start");
  const prev = document.getElementById("ui-timepicker-prev") as HTMLButtonElement | null;
  const next = document.getElementById("ui-timepicker-next") as HTMLButtonElement | null;
  const label = document.getElementById("ui-timepicker-label");
  const dropdown = document.getElementById("ui-timepicker-dropdown");
  const toggle = picker.querySelector<HTMLButtonElement>("[data-timepicker-toggle]");
  const form = document.getElementById("ui-time-form") as HTMLFormElement | null;
  const fromInput = document.getElementById("ui-date-from") as HTMLInputElement | null;
  const toInput = document.getElementById("ui-date-to") as HTMLInputElement | null;

  const base = new URLSearchParams(window.location.search);
  const navigate = (change: Parameters<typeof buildSummaryUrl>[1]): void => {
    const query = buildSummaryUrl(base, change).toString();
    window.location.href = query ? `summary?${query}` : "summary";
  };

  if (interval) {
    const active = picker.querySelector<HTMLButtonElement>(`[data-interval="${CSS.escape(interval)}"]`);
    active?.classList.add("bg-primary/10", "text-primary");
    if (label && active) {
      const text = active.textContent?.replace(/[A-Z0-9]$/, "").trim();
      if (text) label.textContent = text;
    }
  }

  const updateShiftButtons = (): void => {
    if (prev) prev.classList.toggle("invisible", !canShift(from, to, interval, -1));
    if (next) next.classList.toggle("invisible", !canShift(from, to, interval, 1));
  };
  updateShiftButtons();

  prev?.addEventListener("click", () => {
    const range = shiftedRange(from, to, interval, -1);
    if (range) navigate({ from: range.from, to: range.to });
  });
  next?.addEventListener("click", () => {
    const range = shiftedRange(from, to, interval, 1);
    if (range && canShift(from, to, interval, 1)) navigate({ from: range.from, to: range.to });
  });

  picker.querySelectorAll<HTMLButtonElement>("[data-interval]").forEach((button) => {
    button.addEventListener("click", () => {
      const value = button.dataset.interval;
      if (!value) return;
      navigate({ interval: value });
    });
  });

  toggle?.addEventListener("click", (event) => {
    event.stopPropagation();
    dropdown?.classList.toggle("dropdown-open");
  });
  document.addEventListener("click", (event) => {
    if (dropdown && !dropdown.contains(event.target as Node)) dropdown.classList.remove("dropdown-open");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") dropdown?.classList.remove("dropdown-open");
  });

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!fromInput?.value || !toInput?.value) return;
    if (toInput.value < fromInput.value) {
      toInput.setCustomValidity("End date must be after start date.");
      toInput.reportValidity();
      return;
    }
    toInput.setCustomValidity("");
    navigate({ from: fromInput.value, to: toInput.value });
  });

  document.addEventListener("keyup", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
    const key = event.key.toLowerCase();
    const value = INTERVAL_SHORTCUTS[key];
    if (!value) return;
    navigate({ interval: value });
  });
}

function initFilters(payload: SummaryPayload): void {
  const optionsByFilter: Record<string, string[]> = {
    project: payload.availableProjectNames,
    language: payload.availableLanguageNames,
    machine: payload.availableMachineNames,
    label: payload.availableLabelNames,
    category: payload.availableCategoryNames,
  };
  const params = new URLSearchParams(window.location.search);
  const base = new URLSearchParams(window.location.search);

  $$<HTMLSelectElement>("select[data-filter]").forEach((select) => {
    const filter = select.dataset.filter ?? "";
    const options = optionsByFilter[filter] ?? [];
    const current = params.get(filter) === "-" ? "unknown" : params.get(filter) ?? "";
    const names = [...options];
    if (current && !names.includes(current)) names.push(current);
    names.sort((a, b) => a.localeCompare(b));
    select.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = `Filter by ${filter}`;
    select.appendChild(placeholder);
    names.forEach((name) => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name === "unknown" ? "Unknown" : name;
      select.appendChild(option);
    });
    select.value = current;
    select.addEventListener("change", () => {
      const value = select.value;
      const serialized = value === "" ? null : value === "unknown" ? "-" : value;
      const query = buildSummaryUrl(base, { filters: { [filter]: serialized } });
      window.location.href = `summary?${query.toString()}`;
    });
  });
}

function initTopInputs(payload: SummaryPayload): void {
  const lengths: Record<string, number> = {
    projects: payload.projects.length,
    branches: (payload.branches ?? []).length,
    entities: (payload.entities ?? []).length,
    languages: payload.languages.length,
    editors: payload.editors.length,
    operatingSystems: payload.operatingSystems.length,
    machines: payload.machines.length,
    labels: payload.labels.length,
    categories: payload.categories.length,
    timeline: new Set(payload.timelineStats.flatMap((day) => day.projects.map((p) => p.name))).size,
  };
  $$<HTMLInputElement>("input[data-top-n]").forEach((input) => {
    const key = input.dataset.topN ?? "";
    const max = lengths[key] ?? 0;
    input.max = String(Math.max(1, max));
    input.min = "1";
    const current = Number(input.value);
    if (!current || current > max) input.value = String(Math.max(1, Math.min(10, max)));
    else input.value = String(Math.min(current, Math.max(1, max)));
    let timer: number | undefined;
    input.addEventListener("input", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const clamped = Math.max(1, Math.min(Number(input.value) || 1, Math.max(1, max)));
        input.value = String(clamped);
        const canvas = document.querySelector<HTMLCanvasElement>(`canvas[data-chart="${key}"]`);
        if (!canvas) return;
        const chart = charts.get(key as ChartKey);
        if (chart) chart.destroy();
        charts.delete(key as ChartKey);
        renderSingleChart(key as ChartKey, payload);
      }, 150);
    });
  });
}

function renderSingleChart(key: ChartKey, payload: SummaryPayload): void {
  const canvas = document.querySelector<HTMLCanvasElement>(`canvas[data-chart="${key}"]`);
  if (!canvas) return;
  const palette = chartPalette();
  const colors = chartThemeColors();
  const vibrant = isVibrant();
  Chart.defaults.color = colors.text;
  Chart.defaults.borderColor = colors.grid;
  const topInput = document.querySelector<HTMLInputElement>(`input[data-top-n="${key}"]`);

  if (key === "timeline") {
    if (!hasTimelineData(payload.timelineStats)) return;
    renderTimelineChart(canvas, payload, palette, vibrant, topInput);
    return;
  }
  if (key === "hourly") {
    if (!hasHourlyData(payload.hourlyBreakdown)) return;
    renderHourlyChart(canvas, payload, palette, colors, vibrant);
    return;
  }
  const listMap: Record<string, { items: SummaryItem[]; known?: Record<string, string>; horizontal?: boolean }> = {
    projects: { items: payload.projects, horizontal: true },
    branches: { items: payload.branches ?? [] },
    entities: { items: payload.entities ?? [] },
    languages: { items: payload.languages, known: payload.languageColors },
    editors: { items: payload.editors, known: payload.editorColors },
    operatingSystems: { items: payload.operatingSystems, known: payload.osColors },
    machines: { items: payload.machines },
    labels: { items: payload.labels },
    categories: { items: payload.categories },
  };
  const spec = listMap[key];
  if (!spec || !hasListData(spec.items)) return;
  const n = topInput ? Math.max(1, Number(topInput.value) || 10) : 10;
  const items = topItems(spec.items, n);
  if (spec.horizontal) renderProjectsChart(canvas, items, palette, vibrant);
  else renderDoughnutChart(canvas, items, palette, vibrant, spec.known);
}

function initBadge(payload: SummaryPayload): void {
  if (!payload.isProjectDetails) return;
  const badge = document.getElementById("ui-project-badge") as HTMLImageElement | null;
  if (!badge) return;
  const interval = new URLSearchParams(window.location.search).get("interval");
  if (!interval) return;
  badge.src = `api/badge/${encodeURIComponent(payload.userId)}/interval:${encodeURIComponent(interval)}/project:${encodeURIComponent(payload.projectFilter)}`;
  badge.classList.remove("hidden");
}

let activityRequest = 0;

async function loadActivity(payload: SummaryPayload): Promise<void> {
  const container = document.getElementById("ui-activity-chart");
  const loading = document.getElementById("ui-activity-loading");
  const open = document.getElementById("ui-activity-open");
  if (!container) return;
  const request = ++activityRequest;
  loading?.classList.remove("hidden");
  open?.classList.add("hidden");
  try {
    const query = isDarkTheme() ? "dark&noattr" : "noattr";
    const response = await fetch(`api/activity/chart/${encodeURIComponent(payload.userId)}.svg?${query}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const svg = await response.text();
    if (request !== activityRequest) return;
    container.innerHTML = svg;
    loading?.classList.add("hidden");
    open?.classList.remove("hidden");
  } catch {
    if (request !== activityRequest) return;
    if (loading) loading.textContent = "Failed to load activity chart.";
  }
}

function readPayload(): SummaryPayload | null {
  const raw = window.__WAKAPI_UI_DATA__;
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Partial<SummaryPayload>;
  return {
    userId: data.userId ?? "",
    hasData: data.hasData === true,
    isProjectDetails: data.isProjectDetails === true,
    projectFilter: data.projectFilter ?? "",
    rawQuery: data.rawQuery ?? "",
    projects: data.projects ?? [],
    operatingSystems: data.operatingSystems ?? [],
    editors: data.editors ?? [],
    languages: data.languages ?? [],
    machines: data.machines ?? [],
    labels: data.labels ?? [],
    categories: data.categories ?? [],
    branches: data.branches ?? [],
    entities: data.entities ?? [],
    timelineStats: data.timelineStats ?? [],
    hourlyBreakdown: data.hourlyBreakdown ?? [],
    hourlyBreakdownFromTime: data.hourlyBreakdownFromTime ?? "",
    hourlyBreakdownToTime: data.hourlyBreakdownToTime ?? "",
    availableProjectNames: data.availableProjectNames ?? [],
    availableLanguageNames: data.availableLanguageNames ?? [],
    availableMachineNames: data.availableMachineNames ?? [],
    availableLabelNames: data.availableLabelNames ?? [],
    availableCategoryNames: data.availableCategoryNames ?? [],
    editorColors: data.editorColors ?? {},
    languageColors: data.languageColors ?? {},
    osColors: data.osColors ?? {},
    avatarUrl: data.avatarUrl ?? "",
  };
}

export function init(): void {
  const payload = readPayload();
  if (!payload) return;
  if (payload.hasData) {
    initTimePicker();
    initFilters(payload);
    initTopInputs(payload);
    renderCharts(payload);
    initBadge(payload);
    void loadActivity(payload);
    onThemeChange(() => {
      renderCharts(payload);
      void loadActivity(payload);
    });
  }
}
