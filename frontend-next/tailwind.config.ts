import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#111114",
        "ink-secondary": "#6e6e73",
        hairline: "#e8e8ea",
        surface: "#fafafa",
        paper: "#ffffff",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      borderRadius: {
        ferio: "10px",
      },
    },
  },
  plugins: [],
};
export default config;
