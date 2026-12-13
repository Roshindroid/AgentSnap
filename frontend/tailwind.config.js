/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Approved dark SaaS tokens: deep charcoal/navy surfaces.
        ink: {
          950: '#070a0f',
          900: '#0a0e13',
          850: '#0d1219',
          800: '#11161d',
          750: '#151c25',
          700: '#1b232f',
        },
        accent: {
          DEFAULT: '#2dd4bf',
          dim: '#134e4a',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-system',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(0, 0, 0, 0.35), 0 8px 24px rgba(0, 0, 0, 0.35)',
      },
    },
  },
  plugins: [],
};
