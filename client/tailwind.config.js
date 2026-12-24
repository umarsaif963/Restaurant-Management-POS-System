/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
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
            'linear-gradient(to right, rgb(var(--color-cream)) 30%, rgb(var(--color-cream) / 0)),' +
            'linear-gradient(to right, rgb(var(--color-cream) / 0), rgb(var(--color-cream)) 70%),' +
            'linear-gradient(to right, rgb(31 45 39 / 0.08), rgb(31 45 39 / 0)),' +
            'linear-gradient(to left, rgb(31 45 39 / 0.08), rgb(31 45 39 / 0))',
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
        // Theme-aware palette. Each colour reads CSS variables declared in
        // index.css (`:root` for light, `.dark` for dark, `.theme-light` for
        // fixed light areas such as printed receipts).
        paper: 'rgb(var(--color-paper) / <alpha-value>)',
        cream: 'rgb(var(--color-cream) / <alpha-value>)',
        sand: 'rgb(var(--color-sand) / <alpha-value>)',
        // Cream surfaces everywhere instead of harsh pure white, so every
        // card, modal and input sits on the same warm stock as the landing.
        // `bg-white` is remapped to the card surface in dark mode (index.css).
        white: '#fffdf8',
        forest: {
          50: 'rgb(var(--color-forest-50) / <alpha-value>)',
          100: 'rgb(var(--color-forest-100) / <alpha-value>)',
          200: 'rgb(var(--color-forest-200) / <alpha-value>)',
          300: 'rgb(var(--color-forest-300) / <alpha-value>)',
          400: 'rgb(var(--color-forest-400) / <alpha-value>)',
          500: 'rgb(var(--color-forest-500) / <alpha-value>)',
          600: 'rgb(var(--color-forest-600) / <alpha-value>)',
          700: 'rgb(var(--color-forest-700) / <alpha-value>)',
          800: 'rgb(var(--color-forest-800) / <alpha-value>)',
          900: 'rgb(var(--color-forest-900) / <alpha-value>)',
          950: 'rgb(var(--color-forest-950) / <alpha-value>)',
        },
        clay: {
          50: 'rgb(var(--color-clay-50) / <alpha-value>)',
          100: 'rgb(var(--color-clay-100) / <alpha-value>)',
          200: 'rgb(var(--color-clay-200) / <alpha-value>)',
          300: 'rgb(var(--color-clay-300) / <alpha-value>)',
          400: 'rgb(var(--color-clay-400) / <alpha-value>)',
          500: 'rgb(var(--color-clay-500) / <alpha-value>)',
          600: 'rgb(var(--color-clay-600) / <alpha-value>)',
          700: 'rgb(var(--color-clay-700) / <alpha-value>)',
          800: 'rgb(var(--color-clay-800) / <alpha-value>)',
          900: 'rgb(var(--color-clay-900) / <alpha-value>)',
        },
        // Legacy compatibility aliases. Older screens still use `slate` for
        // neutrals and `sky` for info states. `slate` is a warm sand/taupe
        // ramp that ends in deep forest ink, so no cool gray reaches the UI;
        // `sky` is muted slate-teal. New code should use `forest`, `clay`,
        // `paper`, `cream` and `sand` directly.
        slate: {
          50: 'rgb(var(--color-slate-50) / <alpha-value>)',
          100: 'rgb(var(--color-slate-100) / <alpha-value>)',
          200: 'rgb(var(--color-slate-200) / <alpha-value>)',
          300: 'rgb(var(--color-slate-300) / <alpha-value>)',
          400: 'rgb(var(--color-slate-400) / <alpha-value>)',
          500: 'rgb(var(--color-slate-500) / <alpha-value>)',
          600: 'rgb(var(--color-slate-600) / <alpha-value>)',
          700: 'rgb(var(--color-slate-700) / <alpha-value>)',
          800: 'rgb(var(--color-slate-800) / <alpha-value>)',
          900: 'rgb(var(--color-slate-900) / <alpha-value>)',
        },
        sky: {
          50: 'rgb(var(--color-sky-50) / <alpha-value>)',
          100: 'rgb(var(--color-sky-100) / <alpha-value>)',
          400: 'rgb(var(--color-sky-400) / <alpha-value>)',
          500: 'rgb(var(--color-sky-500) / <alpha-value>)',
          600: 'rgb(var(--color-sky-600) / <alpha-value>)',
          700: 'rgb(var(--color-sky-700) / <alpha-value>)',
          800: 'rgb(var(--color-sky-800) / <alpha-value>)',
        },
        red: {
          50: 'rgb(var(--color-red-50) / <alpha-value>)',
          100: 'rgb(var(--color-red-100) / <alpha-value>)',
          200: 'rgb(var(--color-red-200) / <alpha-value>)',
          300: 'rgb(var(--color-red-300) / <alpha-value>)',
          400: 'rgb(var(--color-red-400) / <alpha-value>)',
          500: 'rgb(var(--color-red-500) / <alpha-value>)',
          600: 'rgb(var(--color-red-600) / <alpha-value>)',
          700: 'rgb(var(--color-red-700) / <alpha-value>)',
          800: 'rgb(var(--color-red-800) / <alpha-value>)',
          900: 'rgb(var(--color-red-900) / <alpha-value>)',
          950: 'rgb(var(--color-red-950) / <alpha-value>)',
        },
        amber: {
          50: 'rgb(var(--color-amber-50) / <alpha-value>)',
          100: 'rgb(var(--color-amber-100) / <alpha-value>)',
          200: 'rgb(var(--color-amber-200) / <alpha-value>)',
          300: 'rgb(var(--color-amber-300) / <alpha-value>)',
          400: 'rgb(var(--color-amber-400) / <alpha-value>)',
          500: 'rgb(var(--color-amber-500) / <alpha-value>)',
          600: 'rgb(var(--color-amber-600) / <alpha-value>)',
          700: 'rgb(var(--color-amber-700) / <alpha-value>)',
          800: 'rgb(var(--color-amber-800) / <alpha-value>)',
          900: 'rgb(var(--color-amber-900) / <alpha-value>)',
          950: 'rgb(var(--color-amber-950) / <alpha-value>)',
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