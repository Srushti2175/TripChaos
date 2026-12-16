export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // ── Core 4-colour palette ──────────────────────────
        forest: { DEFAULT:"#1F3123", hover:"#2a4230", light:"#304a37" }, // dark green  → tiles, sidebar, headers
        amber:  { DEFAULT:"#BE6C11", hover:"#9e590d", light:"#d4823a" }, // amber orange → CTAs, accents, active
        tan:    { DEFAULT:"#CFAC7F", light:"#e0c9a5", dark:"#a8865a"  }, // warm tan    → borders, mid surfaces
        parchment: { DEFAULT:"#F0DFC1", dark:"#e5cfa6", light:"#f7edd8" }, // cream       → global BG
        // ── Semantic aliases ──────────────────────────────
        ink:    { DEFAULT:"#1F3123", mid:"#2a4230", light:"#4a6250" },   // body text on light bg
      },
      fontFamily: {
        display: ["'Baloo 2'",  "cursive"],
        body:    ["'Nunito'", "sans-serif"],
      },
      borderRadius: {
        "2xl":"1rem","3xl":"1.5rem","4xl":"2rem",
      },
      boxShadow: {
        card:      "0 2px 10px rgba(31,49,35,0.10), 0 1px 3px rgba(31,49,35,0.07)",
        "card-lg": "0 8px 28px rgba(31,49,35,0.14)",
        tile:      "0 4px 16px rgba(31,49,35,0.20)",
        stamp:     "2px 3px 0 rgba(31,49,35,0.20)",
        inner:     "inset 0 2px 6px rgba(31,49,35,0.08)",
        glow:      "0 0 0 3px rgba(190,108,17,0.25)",
      },
      animation: {
        "float-a": "floatA 5s ease-in-out infinite",
        "float-b": "floatB 7s ease-in-out infinite 1.2s",
        "float-c": "floatA 6s ease-in-out infinite 2.5s",
        "fade-up": "fadeUp 0.35s ease-out forwards",
        "pop":     "pop 0.25s cubic-bezier(0.34,1.56,0.64,1) forwards",
      },
      keyframes: {
        floatA: { "0%,100%":{ transform:"translateY(0) rotate(-2deg)" }, "50%":{ transform:"translateY(-14px) rotate(2deg)" } },
        floatB: { "0%,100%":{ transform:"translateY(0) rotate(1deg)"  }, "50%":{ transform:"translateY(-10px) rotate(-2deg)" } },
        fadeUp: { from:{ opacity:"0", transform:"translateY(14px)" }, to:{ opacity:"1", transform:"translateY(0)" } },
        pop:    { from:{ opacity:"0", transform:"scale(0.88)" },      to:{ opacity:"1", transform:"scale(1)" } },
      },
    },
  },
  plugins: [],
};
