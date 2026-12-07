/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./App.tsx", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--eg-ink) / <alpha-value>)",
        canvas: "rgb(var(--eg-canvas) / <alpha-value>)",
        muted: "rgb(var(--eg-muted) / <alpha-value>)",
        line: "rgb(var(--eg-line) / <alpha-value>)",
        card: "rgb(var(--eg-card) / <alpha-value>)",
        soft: "rgb(var(--eg-soft) / <alpha-value>)",
        raised: "rgb(var(--eg-raised) / <alpha-value>)",
        brand: {
          DEFAULT: "#FF6A00",
          dark: "#17191C",
          soft: "#FFF1E8",
          sky: "#FF6A00",
          navy: "#17191C",
        },
        express: "#FF5A36",
        food: "#F97316",
        grocery: "#059669",
      },
    },
  },
  plugins: [],
};
