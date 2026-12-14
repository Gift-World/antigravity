/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Antigravity design tokens.
        // Neutral by default; colour only ever means STATE:
        //   green = calm, yellow/orange = watch, red = act now.
        // Blue is the one interactive accent (buttons, links, selection).
        ag: {
          black: '#0B0D10',
          surface: '#12151A',
          'surface-hover': '#1A1F27',
          border: '#232932',
          'text-primary': '#E8EAED',
          'text-secondary': '#A3ACB7',
          'text-muted': '#7E8794',
          green: '#3FB27F',
          'green-dim': 'rgba(63, 178, 127, 0.12)',
          yellow: '#F2A93B',
          'yellow-dim': 'rgba(242, 169, 59, 0.12)',
          orange: '#F08A3B',
          'orange-dim': 'rgba(240, 138, 59, 0.12)',
          red: '#F0524F',
          'red-dim': 'rgba(240, 82, 79, 0.14)',
          blue: '#4C8DFF',
          'blue-dim': 'rgba(76, 141, 255, 0.12)',
          purple: '#A3ACB7',
          'purple-dim': 'rgba(163, 172, 183, 0.10)',
        },
      },
      fontFamily: {
        // One family everywhere (Geist). "mono" stays as a name so existing classes
        // keep working, but renders Geist with tabular figures (see index.css).
        display: ['Geist', 'system-ui', 'sans-serif'],
        sans: ['Geist', 'system-ui', 'sans-serif'],
        mono: ['Geist', 'system-ui', 'sans-serif'],
      },
      backgroundImage: {
        // Gradients retired: solid fills only.
        'brand-gradient': 'linear-gradient(#4C8DFF, #4C8DFF)',
        'danger-gradient': 'linear-gradient(#F0524F, #F0524F)',
        'card-gradient': 'linear-gradient(#12151A, #12151A)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'pulse-fast': 'pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'radar-sweep': 'radar 4s linear infinite',
        'flash-critical': 'flash 0.8s ease-in-out infinite alternate',
      },
      keyframes: {
        radar: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        flash: {
          '0%': { opacity: '0.2' },
          '100%': { opacity: '0.9' },
        },
      },
    },
  },
  plugins: [],
};
