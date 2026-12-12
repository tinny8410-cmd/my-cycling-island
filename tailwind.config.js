/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        sea: { 50: '#eef6f7', 100: '#d6eaee', 200: '#b2d6de', 300: '#86bccb', 400: '#5f9fb2', 500: '#4a8497', 600: '#3c6b7c', 700: '#335766' },
        leaf: { 50: '#f1f6ec', 100: '#e0ecd4', 200: '#c4dbae', 300: '#a3c585', 400: '#86ad66', 500: '#6c9150', 600: '#54733e', 700: '#425a33' },
        sand: { 50: '#fbf8f1', 100: '#f5eedf', 200: '#ebdfc4', 300: '#dcc9a0', 400: '#c9ae7a', 500: '#b3935c' },
        sun: { 100: '#fbefcf', 200: '#f6dfa0', 300: '#efc96c', 400: '#e4b04a', 500: '#cf9533' },
        clay: { 300: '#e2a98f', 400: '#d48a6b', 500: '#bf6e50' },
        ink: { 400: '#7d786d', 500: '#5f5a50', 600: '#48443c', 700: '#36332d', 800: '#26241f' },
      },
      fontFamily: {
        display: ['"Baloo 2"', '"Noto Sans TC"', 'system-ui', 'sans-serif'],
        body: ['"Noto Sans TC"', 'system-ui', 'sans-serif'],
        hand: ['"Caveat"', '"Noto Sans TC"', 'cursive'],
      },
      boxShadow: {
        soft: '0 6px 20px -8px rgba(70, 60, 40, 0.25)',
        card: '0 2px 0 rgba(70,60,40,0.06), 0 10px 24px -12px rgba(70,60,40,0.28)',
      },
      borderRadius: { blob: '1.75rem' },
    },
  },
  plugins: [],
};
