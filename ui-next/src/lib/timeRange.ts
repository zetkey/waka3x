type StepUnit = "days" | "months";

const NAMED_STEPS: Record<string, [StepUnit, number]> = {
  today: ["days", 1],
  day: ["days", 1],
  yesterday: ["days", 1],
  "24_hours": ["days", 1],
  last_24_hours: ["days", 1],
  last_day: ["days", 1],
  week: ["days", 7],
  last_week: ["days", 7],
  "7_days": ["days", 7],
  last_7_days: ["days", 7],
  "14_days": ["days", 14],
  last_14_days: ["days", 14],
  "30_days": ["days", 30],
  last_30_days: ["days", 30],
  month: ["months", 1],
  last_month: ["months", 1],
  "6_months": ["months", 6],
  last_6_months: ["months", 6],
  year: ["months", 12],
  "12_months": ["months", 12],
  last_12_months: ["months", 12],
  last_year: ["months", 12],
};

export interface ShiftedRange {
  from: string;
  to: string;
}

function parseDate(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function add(date: Date, unit: StepUnit, n: number): Date {
  const d = new Date(date);
  if (unit === "months") d.setUTCMonth(d.getUTCMonth() + n);
  else d.setUTCDate(d.getUTCDate() + n);
  return d;
}

export function shiftedRange(fromDate: string, toDate: string, interval: string | null, direction: number): ShiftedRange | null {
  const from = parseDate(fromDate);
  const to = parseDate(toDate);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) return null;

  if (interval !== null && ["any", "all_time", "All Time"].includes(interval)) return null;

  let step = interval ? NAMED_STEPS[interval] : undefined;
  if (!step) {
    if (from.getUTCDate() === 1 && to.getUTCDate() === 1) {
      step = ["months", (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth())];
    } else {
      step = ["days", Math.round((to.getTime() - from.getTime()) / 86400000)];
    }
  }

  const [unit, size] = step;
  const newFrom = add(from, unit, direction * size);
  return { from: formatDate(newFrom), to: formatDate(add(newFrom, unit, size)) };
}

export function canShift(fromDate: string, toDate: string, interval: string | null, direction: number, today?: string): boolean {
  const range = shiftedRange(fromDate, toDate, interval, direction);
  if (!range) return false;
  if (direction < 0) return true;
  const now = new Date();
  const todayIso = today ?? new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);
  return range.from <= todayIso;
}

export interface SummaryUrlChange {
  interval?: string;
  from?: string;
  to?: string;
  filters?: Partial<Record<"project" | "language" | "machine" | "label" | "category", string | null>>;
}

export function buildSummaryUrl(base: URLSearchParams, change: SummaryUrlChange): URLSearchParams {
  const params = new URLSearchParams(base);
  if (change.interval !== undefined) {
    params.delete("from");
    params.delete("to");
    params.delete("start");
    params.set("interval", change.interval);
  }
  if (change.from !== undefined) params.set("from", change.from);
  if (change.to !== undefined) params.set("to", change.to);
  if (change.from !== undefined || change.to !== undefined) {
    params.delete("interval");
    params.delete("start");
  }
  if (change.filters) {
    for (const [key, value] of Object.entries(change.filters)) {
      if (value === null || value === undefined || value === "") params.delete(key);
      else params.set(key, value);
    }
  }
  return params;
}

export const INTERVAL_SHORTCUTS: Record<string, string> = {
  d: "today",
  e: "yesterday",
  w: "week",
  m: "month",
  y: "year",
  "1": "last_7_days",
  "2": "last_30_days",
  "3": "last_6_months",
  "4": "last_12_months",
  a: "any",
};
