const STORAGE_KEY = "wakapi-ui-theme";
const VALID = ["light", "dark", "cupcake", "emerald", "dracula", "sunset"];

try {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored && VALID.includes(stored)) {
    document.documentElement.dataset.theme = stored;
  }
} catch {
  // localStorage may be unavailable (privacy mode, sandboxed iframe)
}
