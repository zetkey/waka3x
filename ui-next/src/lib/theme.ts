export const THEMES = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "cupcake", label: "Cupcake" },
  { id: "emerald", label: "Emerald" },
  { id: "dracula", label: "Dracula" },
  { id: "sunset", label: "Sunset" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const THEME_STORAGE_KEY = "wakapi-ui-theme";

export const DARK_THEMES: Set<ThemeId> = new Set(["dark", "dracula", "sunset"]);

const THEME_COLORS: Record<ThemeId, string> = {
  light: "#ffffff",
  dark: "#1d232a",
  cupcake: "#ffffff",
  emerald: "#ffffff",
  dracula: "#1d232a",
  sunset: "#1d232a",
};

const LIGHT_PALETTE = [
  "#2563eb", "#0d9488", "#d97706", "#db2777", "#7c3aed",
  "#0891b2", "#65a30d", "#ea580c", "#4f46e5", "#be123c",
];

const LIGHT_TEXT = "#1f2937";
const LIGHT_GRID = "#d1d5db";

function isValidTheme(value: string | null): value is ThemeId {
  return value !== null && (THEMES as readonly { id: string }[]).some((t) => t.id === value);
}

function storedTheme(): ThemeId | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return isValidTheme(value) ? value : null;
  } catch {
    return null;
  }
}

export function currentTheme(): ThemeId {
  const stored = storedTheme();
  if (stored) return stored;
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function isDarkTheme(): boolean {
  return DARK_THEMES.has(currentTheme());
}

export function setTheme(id: ThemeId): void {
  document.documentElement.dataset.theme = id;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // ignore storage failures
  }
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = THEME_COLORS[id];
  window.dispatchEvent(new CustomEvent("ui:themechange", { detail: { theme: id } }));
}

export function onThemeChange(fn: (theme: ThemeId) => void): void {
  window.addEventListener("ui:themechange", (event) => {
    fn((event as CustomEvent<{ theme: ThemeId }>).detail.theme);
  });
  if (typeof matchMedia === "function") {
    const media = matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", () => {
      if (!storedTheme()) fn(currentTheme());
    });
  }
}

export function chartPalette(): string[] {
  const style = getComputedStyle(document.documentElement);
  const palette: string[] = [];
  for (let i = 1; i <= 10; i++) {
    const value = style.getPropertyValue(`--ui-chart-${i}`).trim();
    palette.push(value || LIGHT_PALETTE[i - 1]);
  }
  return palette;
}

export function chartThemeColors(): { text: string; grid: string } {
  const style = getComputedStyle(document.documentElement);
  return {
    text: style.getPropertyValue("--ui-chart-text").trim() || LIGHT_TEXT,
    grid: style.getPropertyValue("--ui-chart-grid").trim() || LIGHT_GRID,
  };
}

function updateSwitcher(switcher: Element, theme: ThemeId): void {
  const dropdown = switcher.closest(".dropdown");
  switcher.querySelectorAll<HTMLButtonElement>("[data-theme-option]").forEach((option) => {
    const active = option.dataset.themeOption === theme;
    option.classList.toggle("bg-primary/10", active);
    option.classList.toggle("text-primary", active);
    option.setAttribute("aria-pressed", active ? "true" : "false");
    const check = option.querySelector<SVGElement>("[data-theme-check]");
    if (check) check.classList.toggle("invisible", !active);
  });
  if (dropdown) dropdown.setAttribute("data-active-theme", theme);
}

export function initThemeSwitcher(): void {
  const switchers = Array.from(document.querySelectorAll(".ui-theme-switcher"));
  if (switchers.length === 0) return;

  switchers.forEach((switcher) => {
    updateSwitcher(switcher, currentTheme());
    switcher.querySelectorAll<HTMLButtonElement>("[data-theme-option]").forEach((option) => {
      option.addEventListener("click", () => {
        const id = option.dataset.themeOption;
        if (!isValidTheme(id ?? null)) return;
        setTheme(id as ThemeId);
        const dropdown = switcher.closest(".dropdown");
        if (dropdown) dropdown.classList.remove("dropdown-open");
      });
    });
    const trigger = switcher.querySelector<HTMLButtonElement>("[data-theme-toggle]");
    if (trigger) {
      trigger.addEventListener("click", (event) => {
        event.stopPropagation();
        const dropdown = switcher.closest(".dropdown");
        if (dropdown) dropdown.classList.toggle("dropdown-open");
      });
    }
  });

  onThemeChange((theme) => {
    switchers.forEach((switcher) => updateSwitcher(switcher, theme));
  });

  document.addEventListener("click", (event) => {
    switchers.forEach((switcher) => {
      const dropdown = switcher.closest(".dropdown");
      if (dropdown && !dropdown.contains(event.target as Node)) dropdown.classList.remove("dropdown-open");
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    switchers.forEach((switcher) => {
      const dropdown = switcher.closest(".dropdown");
      if (dropdown?.classList.contains("dropdown-open")) {
        dropdown.classList.remove("dropdown-open");
        switcher.querySelector<HTMLButtonElement>("[data-theme-toggle]")?.focus();
      }
    });
  });
}
