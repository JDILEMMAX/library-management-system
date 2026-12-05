/** Obsidian Cyber-Library design tokens, loaded from src/index.css with @config */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#090d16',
          900: '#0f172a',
          800: '#16213a',
        },
        accent: { DEFAULT: '#06b6d4', soft: '#22d3ee' },
        signal: { DEFAULT: '#10b981', soft: '#34d399' },
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Manrope', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      boxShadow: {
        'glow-cyan':
          '0 0 0 1px rgb(6 182 212 / 0.35), 0 14px 40px -14px rgb(6 182 212 / 0.55)',
        'glow-emerald':
          '0 0 0 1px rgb(16 185 129 / 0.35), 0 14px 40px -14px rgb(16 185 129 / 0.5)',
        glass:
          'inset 0 1px 0 0 rgb(255 255 255 / 0.05), 0 18px 40px -22px rgb(0 0 0 / 0.9)',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'none' },
        },
        'route-in': {
          from: { opacity: '0', transform: 'translateY(8px) scale(0.995)' },
          to: { opacity: '1', transform: 'none' },
        },
        'pulse-dot': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.45', transform: 'scale(0.8)' },
        },
        pop: {
          '0%': { opacity: '0', transform: 'scale(0.4)' },
          '60%': { opacity: '1', transform: 'scale(1.25)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'slide-bar': {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(250%)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.55s cubic-bezier(0.22, 1, 0.36, 1) both',
        'route-in': 'route-in 0.4s cubic-bezier(0.22, 1, 0.36, 1) both',
        'pulse-dot': 'pulse-dot 2.2s ease-in-out infinite',
        pop: 'pop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both',
        'slide-bar': 'slide-bar 1.1s ease-in-out infinite',
      },
    },
  },
}
