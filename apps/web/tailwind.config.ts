import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './stores/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        base: '#0A0A0B',
        island: {
          DEFAULT: 'rgba(22, 22, 26, 0.72)',
          border: 'rgba(255, 255, 255, 0.08)',
        },
        accent: {
          DEFAULT: '#5B21B6',
          hover: '#6D28D9',
          soft: 'rgba(91, 33, 182, 0.22)',
        },
        ink: {
          DEFAULT: '#ECECF1',
          secondary: '#C4C4CE',
          muted: '#8B8B98',
        },
        hazard: {
          lockout: '#DC2626',
          battery: '#D97706',
          safe: '#16A34A',
        },
      },
      fontFamily: {
        sans: ['var(--font-barlow)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        island: '16px',
      },
      maxWidth: {
        app: '1080px',
      },
      boxShadow: {
        island: '0 12px 40px rgba(0, 0, 0, 0.45)',
      },
      transitionTimingFunction: {
        'out-soft': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
