export function init(): void {
  const input = document.getElementById("project-search") as HTMLInputElement | null;
  input?.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && input.value) {
      input.value = "";
      input.form?.submit();
    }
  });
}
