/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#f8f9fb",
        sidebar: "#0f172a",
        sidebarActive: "#1e293b",
        primary: "#22c55e",
        border: "#e2e8f0",
        text: {
          primary: "#0f172a",
          secondary: "#64748b",
          muted: "#94a3b8",
        },
      },
      borderRadius: {
        card: "14px",
        control: "8px",
        badge: "20px",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
