export function $<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(selector);
}

export function $$<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export type ToastType = "success" | "error" | "warning" | "info";

export function showToast(message: string, type: ToastType = "success"): void {
  let container = document.getElementById("ui-toast");
  if (!container) {
    container = document.createElement("div");
    container.id = "ui-toast";
    container.className = "toast toast-end z-50";
    document.body.appendChild(container);
  }
  const alert = document.createElement("div");
  alert.className = `alert alert-${type} shadow-lg text-sm`;
  alert.setAttribute("role", "status");
  alert.setAttribute("aria-live", "polite");
  alert.textContent = message;
  container.appendChild(alert);
  window.setTimeout(() => alert.remove(), 3000);
}

export function dismissAlerts(): void {
  $$<HTMLElement>("[data-ui-dismiss]").forEach((button) => {
    button.addEventListener("click", () => {
      button.closest(".alert")?.remove();
    });
  });
}

export function initAlerts(): void {
  dismissAlerts();
  $$<HTMLElement>("[data-ui-alert]").forEach((alert) => {
    if (alert.hidden || alert.classList.contains("hidden")) return;
    if (!alert.classList.contains("alert-success") && !alert.classList.contains("alert-error")) return;
    window.setTimeout(() => {
      if (alert.matches(":hover") || alert.matches(":focus-within")) return;
      alert.remove();
    }, 6000);
  });
}
