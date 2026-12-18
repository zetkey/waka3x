import { startAuthentication, WebAuthnError } from "@simplewebauthn/browser";

function showLoginError(message: string): void {
  const box = document.getElementById("login-error");
  const text = document.getElementById("login-error-text");
  if (!box || !text) return;
  text.textContent = message;
  box.classList.remove("hidden");
}

export function init(): void {
  const button = document.getElementById("webauthn_login") as HTMLButtonElement | null;
  const assertionInput = document.getElementById("webauthn_assertion_json") as HTMLInputElement | null;

  button?.addEventListener("click", async () => {
    if (!assertionInput) return;
    button.disabled = true;
    button.classList.add("loading");
    try {
      const response = await fetch("webauthn/options/", {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      const text = await response.text();
      let parsed: { error?: string; publicKey?: Parameters<typeof startAuthentication>[0]["optionsJSON"] };
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("Invalid response from server");
      }
      if (!response.ok || parsed.error) {
        throw new Error(parsed.error || `Request failed (${response.status})`);
      }
      if (!parsed.publicKey) throw new Error("Missing WebAuthn options");
      const assertion = await startAuthentication({ optionsJSON: parsed.publicKey });
      assertionInput.value = JSON.stringify(assertion);
      assertionInput.form?.submit();
    } catch (error) {
      const message = error instanceof WebAuthnError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Unknown error";
      showLoginError(`WebAuthn authentication failed. Please try again or use your password. ${message}`);
      button.disabled = false;
      button.classList.remove("loading");
    }
  });
}
