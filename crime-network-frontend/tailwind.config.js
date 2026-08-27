/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: {
          DEFAULT: "#0B0F17",
          panel: "#111827",
        },
        slatepanel: "#1E293B",
        cyanaccent: "#06B6D4",
        crimson: "#EF4444",
        amber: "#F59E0B",
        verified: "#64748B",
        glow: "#10B981",
        cluster0: "#3B82F6",
        cluster1: "#8B5CF6",
        cluster2: "#EC4899",
        cluster3: "#10B981",
        cluster4: "#F59E0B",
      },
      fontFamily: {
        display: ["'JetBrains Mono'", "ui-monospace", "monospace"],
        body: ["'Inter'", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 12px rgba(6,182,212,0.55)",
        "glow-crimson": "0 0 12px rgba(239,68,68,0.6)",
        "glow-green": "0 0 12px rgba(16,185,129,0.55)",
      },
      keyframes: {
        pulseRing: {
          "0%": { boxShadow: "0 0 0 0 rgba(245,158,11,0.7)" },
          "70%": { boxShadow: "0 0 0 10px rgba(245,158,11,0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(245,158,11,0)" },
        },
        scanline: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100%)" },
        },
      },
      animation: {
        pulseRing: "pulseRing 1.6s ease-out infinite",
        scanline: "scanline 3s linear infinite",
      },
    },
  },
  plugins: [],
};
