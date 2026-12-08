/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        charcoal: "#1F2937",
        tealbrand: "#0F766E",
        accent: "#EA580C",
      },
    },
  },
  plugins: [],
};
