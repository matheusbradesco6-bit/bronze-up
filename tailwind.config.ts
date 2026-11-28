import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ivory: "var(--ivory)", sand: "var(--sand)", bronze: "var(--bronze)",
        "bronze-dark": "var(--bronze-dark)", brown: "var(--brown)", graphite: "var(--graphite)",
        taupe: "var(--taupe)",
      },
      fontFamily: {
        display: ["var(--font-cormorant)"],
        sans: ["var(--font-manrope)"],
      },
      boxShadow: { soft: "0 20px 60px rgba(56, 41, 31, 0.08)" },
      animation: {
        marquee: "marquee 40s linear infinite",
      },
      keyframes: {
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
