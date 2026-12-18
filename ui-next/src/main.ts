import { $, $$, initAlerts } from "./lib/dom";
import { initCopy } from "./lib/copy";
import { initConfirm } from "./lib/confirm";
import { initThemeSwitcher } from "./lib/theme";
import { renderIcons } from "./icons";

const PAGE_MODULES: Record<string, () => Promise<{ init: () => void | Promise<void> }>> = {
  home: () => import("./pages/home"),
  login: () => import("./pages/login"),
  signup: () => import("./pages/signup"),
  "reset-password": () => import("./pages/reset-password"),
  "set-password": () => import("./pages/set-password"),
  setup: () => import("./pages/setup"),
  summary: () => import("./pages/summary"),
  projects: () => import("./pages/projects"),
  leaderboard: () => import("./pages/leaderboard"),
  settings: () => import("./pages/settings"),
  imprint: () => import("./pages/imprint"),
};

let opener: HTMLElement | null = null;

function closeSidebar(): void {
  const sidebar = $("#ui-sidebar");
  const backdrop = $("#ui-sidebar-backdrop");
  if (!sidebar || !sidebar.classList.contains("ui-sidebar-open")) return;
  sidebar.classList.remove("ui-sidebar-open");
  backdrop?.classList.add("hidden");
  sidebar.setAttribute("aria-hidden", "true");
  opener?.focus();
  opener = null;
}

function openSidebar(trigger: HTMLElement): void {
  const sidebar = $("#ui-sidebar");
  const backdrop = $("#ui-sidebar-backdrop");
  if (!sidebar) return;
  opener = trigger;
  sidebar.classList.add("ui-sidebar-open");
  backdrop?.classList.remove("hidden");
  sidebar.setAttribute("aria-hidden", "false");
  sidebar.querySelector<HTMLElement>("a, button")?.focus();
}

function initPasswordToggles(): void {
  $$<HTMLButtonElement>("[data-password-toggle]").forEach((button) => {
    const selector = button.dataset.passwordToggle;
    if (!selector) return;
    const input = $<HTMLInputElement>(selector);
    if (!input) return;
    button.addEventListener("click", () => {
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      button.setAttribute("aria-label", visible ? "Hide password" : "Show password");
      button.innerHTML = visible
        ? '<i data-lucide="eye-off" class="size-4"></i>'
        : '<i data-lucide="eye" class="size-4"></i>';
      renderIcons(button);
    });
  });
}

const SIDEBAR_COLLAPSED_KEY = "wakapi-ui-sidebar-collapsed";

function initSidebarCollapse(sidebar: HTMLElement): void {
  const button = $("#ui-sidebar-collapse");
  if (!button) return;
  const links = $$<HTMLAnchorElement>(".ui-nav-link", sidebar);
  const apply = (collapsed: boolean): void => {
    document.documentElement.classList.toggle("ui-sidebar-collapsed", collapsed);
    const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
    button.setAttribute("aria-expanded", collapsed ? "false" : "true");
    button.setAttribute("aria-label", label);
    button.setAttribute("title", label);
    links.forEach((link) => {
      const text = link.querySelector(".ui-sidebar-label")?.textContent?.trim();
      if (collapsed && text) link.title = text;
      else link.removeAttribute("title");
    });
  };
  apply(document.documentElement.classList.contains("ui-sidebar-collapsed"));
  button.addEventListener("click", () => {
    const collapsed = !document.documentElement.classList.contains("ui-sidebar-collapsed");
    apply(collapsed);
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
    } catch {
      // ignore storage failures
    }
  });
}

export function initSidebar(): void {
  const sidebar = $("#ui-sidebar");
  if (!sidebar) return;
  const trigger = $("#ui-sidebar-open");
  if (trigger) trigger.addEventListener("click", () => openSidebar(trigger));
  $("#ui-sidebar-backdrop")?.addEventListener("click", closeSidebar);
  sidebar.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("a")) closeSidebar();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSidebar();
  });
  initSidebarCollapse(sidebar);
}

function initActiveNav(): void {
  const path = window.location.pathname.replace(/\/+$/, "");
  const map: Record<string, string[]> = {
    "/summary": ["/summary"],
    "/projects": ["/projects", "/summary"],
    "/leaderboard": ["/leaderboard"],
    "/settings": ["/settings"],
  };
  const active = new Set<string>();
  for (const [key, roots] of Object.entries(map)) {
    if (roots.some((root) => path.endsWith(root))) {
      active.add(key);
      break;
    }
  }
  // Summary and projects both highlight according to the current route; project details are /summary.
  if (path.endsWith("/summary")) active.add("/summary");
  $$<HTMLAnchorElement>("a[data-nav]").forEach((link) => {
    const nav = link.dataset.nav ?? "";
    if (active.has(nav)) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
}

async function boot(): Promise<void> {
  initThemeSwitcher();
  initPasswordToggles();
  initSidebar();
  initAlerts();
  initCopy();
  initConfirm();
  initActiveNav();
  renderIcons();

  const page = document.body.dataset.page;
  if (page && PAGE_MODULES[page]) {
    try {
      const module = await PAGE_MODULES[page]();
      await module.init();
      renderIcons();
    } catch (error) {
      console.error(`Failed to initialize page "${page}"`, error);
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => void boot());
} else {
  void boot();
}
