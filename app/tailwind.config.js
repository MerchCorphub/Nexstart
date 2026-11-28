/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#101E32', 700: '#18293F', 600: '#22364F' },
        brand: { DEFAULT: '#F49A32', dark: '#D97F17', light: '#FDEBD6' },
        mist: '#F3F5F7',
        charcoal: '#263442',
      },
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem' },
    },
  },
  plugins: [],
};
