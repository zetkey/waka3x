import { startRegistration, WebAuthnError } from "@simplewebauthn/browser";
import { $$, showToast } from "../lib/dom";
import { confirmSubmit } from "../lib/confirm";
import { currentTheme, setTheme, THEMES, type ThemeId } from "../lib/theme";

const TAB_STORAGE_KEY = "wakapi-ui-settings-tab";
const TABS = ["account", "data", "permissions", "integrations", "subscription", "api_keys", "danger_zone"];

function availableTabs(): string[] {
  return $$<HTMLButtonElement>("[data-tab]").map((button) => button.dataset.tab ?? "").filter(Boolean);
}

function activateTab(tab: string, writeHash: boolean): void {
  const tabs = availableTabs();
  const target = tabs.includes(tab) ? tab : tabs[0] ?? "account";
  $$<HTMLButtonElement>("[data-tab]").forEach((button) => {
    const active = button.dataset.tab === target;
    button.classList.toggle("tab-active", active);
    button.setAttribute("aria-selected", active ? "true" : "false");
    button.setAttribute("tabindex", active ? "0" : "-1");
  });
  $$<HTMLElement>("[data-tab-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.tabPanel !== target;
  });
  try {
    sessionStorage.setItem(TAB_STORAGE_KEY, target);
  } catch {
    // ignore
  }
  if (writeHash && window.location.hash.slice(1) !== target) {
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${target}`);
  }
}

function initTabs(): void {
  const tabs = availableTabs();
  if (tabs.length === 0) return;
  const fromHash = window.location.hash.slice(1);
  let initial = fromHash;
  if (!initial) {
    try {
      initial = sessionStorage.getItem(TAB_STORAGE_KEY) ?? "";
    } catch {
      initial = "";
    }
  }
  if (!TABS.includes(initial) || !tabs.includes(initial)) initial = tabs[0];
  activateTab(initial, false);

  $$<HTMLButtonElement>("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      const tab = button.dataset.tab ?? "";
      activateTab(tab, true);
    });
  });
  window.addEventListener("hashchange", () => {
    const hash = window.location.hash.slice(1);
    if (hash && tabs.includes(hash)) activateTab(hash, false);
  });
}

function initTimezones(): void {
  const select = document.getElementById("select-timezone") as HTMLSelectElement | null;
  if (!select) return;
  const current = select.dataset.currentLocation ?? "";
  let zones: string[] = [];
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    if (typeof intl.supportedValuesOf === "function") zones = intl.supportedValuesOf("timeZone");
  } catch {
    zones = [];
  }
  if (zones.length === 0) {
    zones = [
      "UTC",
      "Asia/Jakarta",
      "Asia/Makassar",
      "Asia/Jayapura",
      "America/New_York",
      "Europe/Berlin",
    ];
  }
  const existing = select.value;
  select.innerHTML = "";
  const localOption = document.createElement("option");
  localOption.value = "Local";
  localOption.textContent = "Local server time";
  select.appendChild(localOption);
  const sorted = [...new Set(zones)].sort((a, b) => a.localeCompare(b));
  for (const zone of sorted) {
    const option = document.createElement("option");
    option.value = zone;
    option.textContent = zone;
    select.appendChild(option);
  }
  const wanted = current || existing || "Local";
  if (wanted !== "Local" && !sorted.includes(wanted)) {
    const extra = document.createElement("option");
    extra.value = wanted;
    extra.textContent = `${wanted} (current)`;
    select.appendChild(extra);
  }
  select.value = wanted;
}

function initThemeCard(): void {
  const buttons = $$<HTMLButtonElement>("[data-theme-choice]");
  if (buttons.length === 0) return;
  const sync = (): void => {
    const active = currentTheme();
    buttons.forEach((button) => {
      const isActive = button.dataset.themeChoice === active;
      button.classList.toggle("btn-primary", isActive);
      button.classList.toggle("btn-outline", !isActive);
      button.setAttribute("aria-pressed", isActive ? "true" : "false");
    });
  };
  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.themeChoice as ThemeId;
      if (!THEMES.some((t) => t.id === id)) return;
      setTheme(id);
      sync();
    });
  });
  window.addEventListener("ui:themechange", sync);
  sync();
}

function initVibrantToggle(): void {
  const select = document.getElementById("vibrant-color-toggle") as HTMLSelectElement | null;
  if (!select) return;
  try {
    select.value = localStorage.getItem("wakapi_vibrant_colors") === "true" ? "true" : "false";
  } catch {
    select.value = "false";
  }
  select.addEventListener("change", () => {
    try {
      localStorage.setItem("wakapi_vibrant_colors", select.value === "true" ? "true" : "false");
      showToast("Chart color preference saved", "success");
    } catch {
      showToast("Could not save preference", "error");
    }
  });
}

function initPasswordValidation(): void {
  const form = document.getElementById("change-password-form") as HTMLFormElement | null;
  if (!form) return;
  const next = document.getElementById("password_new") as HTMLInputElement | null;
  const repeat = document.getElementById("password_repeat") as HTMLInputElement | null;
  const mismatch = document.getElementById("password-mismatch");
  const check = (): boolean => {
    const bad = !!next && !!repeat && repeat.value !== "" && next.value !== repeat.value;
    mismatch?.classList.toggle("hidden", !bad);
    repeat?.setCustomValidity(bad ? "Passwords do not match." : "");
    return !bad;
  };
  next?.addEventListener("input", check);
  repeat?.addEventListener("input", check);
  form.addEventListener("submit", (event) => {
    if (!check()) {
      event.preventDefault();
      repeat?.focus();
    }
  });
}

function initWebAuthnAdd(): void {
  const form = document.getElementById("form-webauthn-add") as HTMLFormElement | null;
  if (!form) return;
  const error = document.getElementById("webauthn-add-error");
  const credentialInput = document.getElementById("credential_json") as HTMLInputElement | null;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!credentialInput) return;
    error?.classList.add("hidden");
    try {
      const response = await fetch("settings/webauthn/options/", { headers: { Accept: "application/json" } });
      const parsed = await response.json();
      if (!response.ok || parsed.error) throw new Error(parsed.error || `Request failed (${response.status})`);
      if (!parsed.publicKey) throw new Error("Missing WebAuthn registration options");
      const credential = await startRegistration({ optionsJSON: parsed.publicKey });
      credentialInput.value = JSON.stringify(credential);
      form.submit();
    } catch (err) {
      const message = err instanceof WebAuthnError ? err.message : err instanceof Error ? err.message : "Unknown error";
      if (error) {
        error.textContent = `Error: ${message}`;
        error.classList.remove("hidden");
      }
    }
  });
}

function initWakatimeImport(): void {
  const form = document.getElementById("form-import-wakatime") as HTMLFormElement | null;
  if (!form) return;
  const legacyField = document.getElementById("use_legacy_importer") as HTMLInputElement | null;
  const legacyCheckbox = document.getElementById("use_legacy_importer_tmp") as HTMLInputElement | null;
  $$<HTMLButtonElement>("[data-wakatime-import]").forEach((button) => {
    button.addEventListener("click", () => {
      if (legacyField) legacyField.value = (legacyCheckbox?.checked ?? false).toString();
      confirmSubmit(form, {
        title: "Import WakaTime data?",
        message: "The import can not be undone.",
        confirmLabel: "Import",
      });
    });
  });
}

function initReadmeCards(): void {
  const host = window.location.host;
  const card = document.querySelector<HTMLImageElement>("[data-readme-card]");
  const text = document.querySelector<HTMLTextAreaElement>("[data-readme-card-text]");
  const imageTemplate = card?.getAttribute("src-template");
  const textTemplate = text?.getAttribute("src-template");
  if (card && imageTemplate) card.src = imageTemplate.replaceAll("%s", host);
  if (text && textTemplate) text.value = textTemplate.replaceAll("%s", host);
}

export function init(): void {
  initTabs();
  initTimezones();
  initThemeCard();
  initVibrantToggle();
  initPasswordValidation();
  initWebAuthnAdd();
  initWakatimeImport();
  initReadmeCards();
}
