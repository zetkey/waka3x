export function init(): void {
  const form = document.getElementById("set-password-form") as HTMLFormElement | null;
  if (!form) return;
  const password = document.getElementById("password") as HTMLInputElement | null;
  const repeat = document.getElementById("password_repeat") as HTMLInputElement | null;
  const error = document.getElementById("set-password-error");
  function validate(): boolean {
    const mismatch = !!password && !!repeat && repeat.value !== "" && password.value !== repeat.value;
    error?.classList.toggle("hidden", !mismatch);
    if (mismatch && error) error.textContent = "Passwords do not match.";
    return !mismatch;
  }
  repeat?.addEventListener("input", validate);
  form.addEventListener("submit", (event) => {
    if (!validate()) {
      event.preventDefault();
      repeat?.focus();
    }
  });
}
