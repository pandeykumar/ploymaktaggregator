/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#0d0d0d',
          light: '#1a1a1a',
          lighter: '#252525',
        },
        yes: {
          DEFAULT: '#00d26a',
          dark: '#00b85c',
        },
        no: {
          DEFAULT: '#ff4444',
          dark: '#e63c3c',
        },
        accent: {
          DEFAULT: '#3b82f6',
          dark: '#2563eb',
        },
        border: '#2d2d2d',
        muted: '#a0a0a0',
      },
    },
  },
  plugins: [],
}
