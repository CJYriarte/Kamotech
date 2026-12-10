/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          main: '#063B78',
          deep: '#042A54',
        },
        sky: {
          primary: '#0868A9',
          deep: '#07548B',
        },
        cyan: {
          light: '#5CCCF5',
          pale: '#BDEEFF',
        },
        cloud: {
          DEFAULT: '#FFFFFF',
          50: '#F6F8FA',
          100: '#EDF4F8',
          200: '#D6E1E8',
        },
        brand: {
          red: '#CE233F',
          redDeep: '#B51D34',
        },
        gold: {
          DEFAULT: '#FFC400',
          light: '#FFD43B',
        },
        ink: {
          primary: '#0B2E59',
          secondary: '#55708F',
          muted: '#546C80',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 4px 20px rgba(11,46,89,0.08)',
        softLg: '0 8px 30px rgba(11,46,89,0.12)',
      },
    },
  },
  plugins: [],
};