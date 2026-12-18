import { $, $$, showToast } from "./dom";

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy copy
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function targetText(button: HTMLElement): string {
  const literal = button.dataset.copyText;
  if (literal !== undefined) return literal;
  const selector = button.dataset.copy;
  if (!selector) return "";
  const target = $<HTMLInputElement | HTMLElement>(selector);
  if (!target) return "";
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return target.value;
  }
  return target.textContent?.trim() ?? "";
}

export function initCopy(): void {
  $$<HTMLElement>("[data-copy], [data-copy-text]").forEach((button) => {
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      const ok = await copyText(targetText(button));
      showToast(ok ? "Copied to clipboard" : "Copy failed", ok ? "success" : "error");
    });
  });
}
