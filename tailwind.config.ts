import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // tela larga: tablet, ou celular deitado
      screens: { wide: { raw: '(min-width: 1000px), (orientation: landscape) and (min-width: 700px)' } },
      fontFamily: {
        // "Vivalo Icons" primeiro: desenha os emojis com os ícones próprios (só cobre emojis, o texto segue na Inter)
        sans: ['"Vivalo Icons"', '"Inter Variable"', '-apple-system', 'BlinkMacSystemFont', '"SF Pro Display"', 'Roboto', 'system-ui', 'sans-serif'],
        serif: ['"Vivalo Icons"', '"Literata Variable"', '"New York"', 'Georgia', 'serif'],
        mono: ['"Vivalo Icons"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
