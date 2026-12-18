const STORAGE_KEY = "wakapi-ui-theme";
const VALID = ["light", "dark", "cupcake", "emerald", "dracula", "sunset"];
const SIDEBAR_KEY = "wakapi-ui-sidebar-collapsed";

try {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored && VALID.includes(stored)) {
    document.documentElement.dataset.theme = stored;
  }
  if (localStorage.getItem(SIDEBAR_KEY) === "1") {
    document.documentElement.classList.add("ui-sidebar-collapsed");
  }
} catch {
  // localStorage may be unavailable (privacy mode, sandboxed iframe)
}
