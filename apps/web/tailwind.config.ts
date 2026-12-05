import type { Config } from 'tailwindcss';
const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { bg: c('bg'), surface: c('surface'), ink: c('ink'), muted: c('muted'), line: c('line'), leaf: c('leaf'), 'leaf-soft': c('leaf-soft'),
        mango: c('mango'), 'mango-soft': c('mango-soft'), beet: c('beet'), 'beet-soft': c('beet-soft'), blue: c('blue'), 'on-strong': c('on-strong'), 'on-mango': c('on-mango') },
      fontFamily: { display: ['var(--font-display)', 'system-ui', 'sans-serif'], sans: ['var(--font-body)', 'system-ui', 'sans-serif'] },
      borderRadius: { shelf: '14px' },
    },
  },
  plugins: [],
} satisfies Config;
