import md5 from "blueimp-md5";
import { $ } from "../lib/dom";

function passwordStrength(password: string): { score: number; label: string; color: string } {
  let score = 0;
  if (password.length >= 6) score++;
  if (password.length >= 10) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  if (password.length === 0) return { score: 0, label: "Password strength", color: "bg-base-300" };
  if (score <= 1) return { score: 20, label: "Weak", color: "bg-error" };
  if (score === 2) return { score: 40, label: "Fair", color: "bg-warning" };
  if (score === 3) return { score: 65, label: "Good", color: "bg-info" };
  if (score === 4) return { score: 85, label: "Strong", color: "bg-success" };
  return { score: 100, label: "Very strong", color: "bg-success" };
}

export function init(): void {
  const form = document.getElementById("signup-form") as HTMLFormElement | null;
  if (!form) return;
  const locationInput = document.getElementById("input-location") as HTMLInputElement | null;
  const username = document.getElementById("username") as HTMLInputElement | null;
  const email = document.getElementById("email") as HTMLInputElement | null;
  const preview = document.getElementById("avatar-preview") as HTMLImageElement | null;
  const password = document.getElementById("password") as HTMLInputElement | null;
  const passwordRepeat = document.getElementById("password_repeat") as HTMLInputElement | null;
  const strengthBar = document.getElementById("password-strength-bar");
  const strengthLabel = document.getElementById("password-strength-label");

  if (locationInput) {
    locationInput.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
    if (!locationInput.value) locationInput.value = "Local";
  }

  const template = form.dataset.avatarTemplate ?? "";
  const fallback = form.dataset.defaultAvatar ?? "assets/images/unknown.svg";
  let timer: number | undefined;

  function updateAvatar(): void {
    if (!preview) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (!template) {
        preview.src = fallback;
        return;
      }
      const name = username?.value ?? "";
      const mail = email?.value ?? "";
      const needName = template.includes("{username") && !name;
      const needMail = template.includes("{email") && !mail;
      if (needName || needMail) {
        preview.src = fallback;
        return;
      }
      let url = template
        .replaceAll("{username}", name)
        .replaceAll("{email}", mail)
        .replaceAll("{username_hash}", md5(name))
        .replaceAll("{email_hash}", md5(mail));
      if (url.includes("{")) url = fallback;
      preview.src = url;
    }, 250);
  }

  username?.addEventListener("input", updateAvatar);
  email?.addEventListener("input", updateAvatar);
  updateAvatar();

  function updateStrength(): void {
    const strength = passwordStrength(password?.value ?? "");
    if (strengthBar) {
      strengthBar.style.width = `${strength.score}%`;
      strengthBar.className = `h-full rounded-full transition-all duration-300 ${strength.color}`;
    }
    if (strengthLabel) strengthLabel.textContent = strength.label;
  }
  password?.addEventListener("input", updateStrength);

  form.addEventListener("submit", (event) => {
    if (password && passwordRepeat && password.value !== passwordRepeat.value) {
      event.preventDefault();
      passwordRepeat.setCustomValidity("Passwords do not match.");
      passwordRepeat.reportValidity();
      passwordRepeat.addEventListener("input", () => passwordRepeat.setCustomValidity(""), { once: true });
    }
  });
}
