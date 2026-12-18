/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./views/*.tpl.html", "./src/**/*.ts"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)"],
        mono: ["var(--font-mono)"],
      },
    },
  },
  plugins: [require("daisyui")],
  daisyui: {
    themes: ["light", "dark", "cupcake", "emerald", "dracula", "sunset"],
    darkTheme: "dark",
    logs: false,
  },
  safelist: ["alert-error", "alert-success", "alert-warning", "modal-open", "hidden", "loading", "loading-spinner", "ui-sidebar-open"],
};
