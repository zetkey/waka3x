import { $ } from "./dom";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
}

let pendingForm: HTMLFormElement | null = null;

function ensureDialog(): HTMLDialogElement {
  let dialog = document.getElementById("ui-confirm") as HTMLDialogElement | null;
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "ui-confirm";
    dialog.className = "modal";
    dialog.innerHTML = `
      <div class="modal-box max-w-md">
        <h3 class="font-bold text-lg" data-confirm-title></h3>
        <p class="py-4 text-sm text-base-content/70" data-confirm-message></p>
        <div class="modal-action">
          <button type="button" class="ui-btn-ghost" data-confirm-cancel>Cancel</button>
          <button type="button" class="ui-btn-danger" data-confirm-ok>Confirm</button>
        </div>
      </div>`;
    document.body.appendChild(dialog);
  }
  if (dialog.dataset.bound !== "true") {
    dialog.dataset.bound = "true";
    $("[data-confirm-cancel]", dialog)?.addEventListener("click", () => {
      pendingForm = null;
      dialog!.close();
    });
    $("[data-confirm-ok]", dialog)?.addEventListener("click", () => {
      const form = pendingForm;
      pendingForm = null;
      dialog!.close();
      form?.submit();
    });
    dialog.addEventListener("close", () => {
      pendingForm = null;
    });
  }
  return dialog;
}

export function confirmSubmit(form: HTMLFormElement, options: ConfirmOptions): void {
  const dialog = ensureDialog();
  const title = $("[data-confirm-title]", dialog);
  const message = $("[data-confirm-message]", dialog);
  const ok = $<HTMLButtonElement>("[data-confirm-ok]", dialog);
  if (title) title.textContent = options.title;
  if (message) message.textContent = options.message;
  if (ok) ok.textContent = options.confirmLabel ?? "Confirm";
  pendingForm = form;
  dialog.showModal();
}

const CONFIRMS: Array<{ formId: string; options: ConfirmOptions }> = [
  {
    formId: "form-regenerate-summaries",
    options: { title: "Regenerate summaries?", message: "All summaries will be recomputed from raw heartbeats. This may take a while.", confirmLabel: "Regenerate" },
  },
  {
    formId: "form-clear-data",
    options: { title: "Clear all data?", message: "This cannot be undone. All your heartbeats will be removed.", confirmLabel: "Clear data" },
  },
  {
    formId: "form-change-username",
    options: { title: "Change username?", message: "This cannot be undone. You will need to log in with the new username.", confirmLabel: "Change username" },
  },
  {
    formId: "form-delete-user",
    options: { title: "Delete account?", message: "This cannot be undone. All data, including heartbeats, will be erased.", confirmLabel: "Delete account" },
  },
];

export function initConfirm(): void {
  CONFIRMS.forEach(({ formId, options }) => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      confirmSubmit(form, options);
    });
  });
}
