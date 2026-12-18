export function init(): void {
  const counters = Array.from(document.querySelectorAll<HTMLElement>("[data-count]"));
  if (counters.length === 0 || typeof matchMedia !== "function") return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  counters.forEach((el) => {
    const target = Number(el.dataset.count ?? "0");
    if (!Number.isFinite(target) || target <= 0 || target > 1_000_000) return;
    const duration = 600;
    const start = performance.now();
    function frame(now: number): void {
      const progress = Math.min(1, (now - start) / duration);
      el.textContent = String(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
