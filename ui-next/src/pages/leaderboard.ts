export function init(): void {
  document.querySelectorAll<HTMLAnchorElement>('a[role="tab"]').forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll('a[role="tab"]').forEach((other) => {
        other.classList.remove("tab-active");
        other.removeAttribute("aria-selected");
      });
      tab.classList.add("tab-active");
      tab.setAttribute("aria-selected", "true");
    });
  });
}
