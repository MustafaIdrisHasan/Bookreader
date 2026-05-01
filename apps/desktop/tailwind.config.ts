import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./features/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: {
          50: "#faf8f4",
          100: "#f5f0e8",
          200: "#eee8de",
          300: "#e2dbd0",
          400: "#d4cbbf",
          500: "#b8afa3",
          600: "#958c82",
        },
        charcoal: {
          500: "#4a4a54",
          600: "#35353d",
          700: "#2a2a32",
          800: "#222228",
          900: "#1c1c22",
          950: "#121216",
        },
        coral: {
          50: "#fef3f0",
          100: "#fde4de",
          200: "#facabd",
          300: "#f2a28f",
          400: "#e0826e",
          500: "#c96b5b",
          600: "#b55a4a",
          700: "#974a3d",
        },
      },
      borderRadius: {
        "2.5xl": "20px",
        "3.5xl": "28px",
        "4xl": "32px",
      },
      boxShadow: {
        "card-sm": "0 1px 2px rgba(0,0,0,0.04), 0 2px 8px rgba(120,100,80,0.04)",
        card: "0 1px 3px rgba(0,0,0,0.04), 0 6px 24px rgba(120,100,80,0.06)",
        "card-hover": "0 4px 12px rgba(0,0,0,0.05), 0 20px 48px rgba(120,100,80,0.10)",
        "card-lg": "0 8px 32px rgba(0,0,0,0.06), 0 24px 64px rgba(120,100,80,0.08)",
        "card-xl": "0 16px 48px rgba(0,0,0,0.08), 0 32px 80px rgba(120,100,80,0.10)",
        "inner-soft": "inset 0 1px 2px rgba(120,100,80,0.06)",
        glow: "0 0 0 1px rgba(201,107,91,0.15), 0 0 20px rgba(201,107,91,0.10)",
      },
      fontFamily: {
        display: ['"Georgia"', '"Times New Roman"', "serif"],
        body: ["var(--font-inter)", '"Inter"', "system-ui", "sans-serif"],
        sans: ["var(--font-inter)", '"Inter"', "system-ui", "sans-serif"],
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.96)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.25s ease-out",
        "slide-up": "slide-up 0.3s ease-out",
        "scale-in": "scale-in 0.2s ease-out",
        shimmer: "shimmer 2s infinite linear",
      },
    },
  },
  plugins: [],
};
export default config;
