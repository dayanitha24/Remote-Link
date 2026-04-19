/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        mono: ['"JetBrains Mono"', 'monospace'],
        sans: ['"Space Grotesk"', 'sans-serif'],
      },
      colors: {
        terminal: {
          bg:     '#0a0e1a',
          panel:  '#0f1520',
          border: '#1e2d45',
          green:  '#00ff88',
          cyan:   '#00d4ff',
          red:    '#ff4455',
          amber:  '#ffaa00',
          dim:    '#3a4a5c',
          text:   '#c8d8e8',
          muted:  '#5a7080',
        },
      },
      // NOTE: animate-fade-in / animate-slide-up / animate-blink are defined
      // directly in index.css so they are never tree-shaken by Tailwind's JIT.
      // Only add here if you need Tailwind utility variants (hover:, md:, etc.)
    },
  },
  plugins: [],
}
