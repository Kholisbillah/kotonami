/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)'],
        display: ['var(--font-display)'],
        jp: ['var(--font-jp)'],
      },
      colors: {
        ink: '#141619',
        limepop: 'var(--accent-lime)',
        periwinkle: 'var(--accent-periwinkle)',
        orchid: 'var(--accent-orchid)',
        mintpop: 'var(--accent-mint)',
        cream: 'var(--accent-cream)',
        cobalt: 'var(--accent-cobalt)',
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        'surface-hover': 'var(--bg-surface-hover)',
        tile: 'var(--bg-tile)',
        elevated: 'var(--bg-elevated)',
        'ink-primary': 'var(--ink)',
        'ink-muted': 'var(--ink-muted)',
        'ink-subtle': 'var(--ink-subtle)',
      },
      borderRadius: {
        card: 'var(--radius-card)',
        tile: 'var(--radius-tile)',
        control: 'var(--radius-control)',
      },
      boxShadow: {
        dock: '0 10px 30px -6px rgba(20, 22, 25, 0.14), 0 2px 8px -2px rgba(20, 22, 25, 0.06)',
        'dock-dark': '0 12px 32px -6px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.08)',
      },
    },
  },
  plugins: [],
};
