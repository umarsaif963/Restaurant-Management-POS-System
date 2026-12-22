/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  plugins: [
    // Edge shadows that appear only while a horizontally scrollable region
    // actually has content off-screen, so wide tables signal they can be
    // swiped on narrow viewports. Pure CSS, driven by `background-attachment:
    // local` vs `scroll` - no JS scroll listeners.
    function ({ addUtilities }) {
      addUtilities({
        '.scroll-x': {
          overflowX: 'auto',
          backgroundImage:
            'linear-gradient(to right, #fffdf8 30%, rgba(255,253,248,0)),' +
            'linear-gradient(to right, rgba(255,253,248,0), #fffdf8 70%),' +
            'linear-gradient(to right, rgba(31,45,39,0.08), rgba(31,45,39,0)),' +
            'linear-gradient(to left, rgba(31,45,39,0.08), rgba(31,45,39,0))',
          backgroundPosition: 'left center, right center, left center, right center',
          backgroundRepeat: 'no-repeat',
          backgroundSize: '36px 100%, 36px 100%, 12px 100%, 12px 100%',
          backgroundAttachment: 'local, local, scroll, scroll',
        },
      });
    },
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        // Marketing display face: the same geometric sans as the product UI,
        // set heavier and tighter for landing-page headings.
        display: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      colors: {
        // Landing-page palette: warm paper, sage, deep forest and terracotta.
        paper: '#f8f4eb',
        cream: '#fffdf8',
        sand: '#efe7d8',
        // Cream surfaces everywhere instead of harsh pure white, so every
        // card, modal and input sits on the same warm stock as the landing.
        white: '#fffdf8',
        forest: {
          50: '#f2f7f3',
          100: '#e3ede5',
          200: '#cfe0d3',
          300: '#abc8b5',
          400: '#7fa690',
          500: '#527f6b',
          600: '#3a6553',
          700: '#2e5646',
          800: '#264639',
          900: '#1f3a30',
          950: '#162b24',
        },
        clay: {
          50: '#fdf3ed',
          100: '#fae3d5',
          200: '#f4c8b0',
          300: '#e9a380',
          400: '#da7b52',
          500: '#c65d2d',
          600: '#b24e22',
          700: '#933f1e',
          800: '#76341b',
          900: '#5f2c18',
        },
        // Legacy compatibility aliases. Older screens still use `slate` for
        // neutrals and `sky` for info states. `slate` is a warm sand/taupe
        // ramp that ends in deep forest ink, so no cool gray reaches the UI;
        // `sky` is muted slate-teal. New code should use `forest`, `clay`,
        // `paper`, `cream` and `sand` directly.
        slate: {
          50: '#f9f5ec',
          100: '#f2ebde',
          200: '#e6dcc9',
          300: '#d2c5ad',
          400: '#a69680',
          500: '#7e7161',
          600: '#5e5345',
          700: '#443c32',
          800: '#2c3a33',
          900: '#1f2d27',
        },
        sky: {
          50: '#eff3f6',
          100: '#dfe8ee',
          400: '#7396ac',
          500: '#557a92',
          600: '#446279',
          700: '#3a5265',
          800: '#334655',
        },
        // Deep green-black used for dark marketing bands and the footer.
        ink: {
          950: '#070d0b',
          800: '#11201b',
          700: '#1a2d26',
        },
        // Warm paper tones for marketing page backgrounds.
        bone: {
          50: '#fdfcfa',
          100: '#f8f6f1',
        },
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(31 45 39 / 0.05), 0 1px 3px 0 rgb(31 45 39 / 0.04)',
        lifted:
          '0 4px 6px -1px rgb(31 45 39 / 0.07), 0 2px 4px -2px rgb(31 45 39 / 0.05)',
        pop: '0 20px 45px -12px rgb(22 43 36 / 0.28), 0 8px 16px -8px rgb(22 43 36 / 0.14)',
        'clay-glow': '0 4px 14px -4px rgb(198 93 45 / 0.4)',
        // Large, soft shadow for the product preview stages on marketing pages.
        stage:
          '0 32px 70px -28px rgb(7 13 11 / 0.35), 0 12px 24px -16px rgb(7 13 11 / 0.2)',
        'stage-sm':
          '0 18px 40px -20px rgb(7 13 11 / 0.28), 0 6px 14px -10px rgb(7 13 11 / 0.16)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-in-up': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(12px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.2s ease-out both',
        'slide-in-up': 'slide-in-up 0.25s ease-out both',
        'scale-in': 'scale-in 0.2s ease-out both',
        'slide-in-right': 'slide-in-right 0.25s ease-out both',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
};