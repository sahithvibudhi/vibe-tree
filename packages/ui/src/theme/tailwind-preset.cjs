const color = (name) => `hsl(var(--${name}))`;
const pair = (name) => ({ DEFAULT: color(name), foreground: color(`${name}-foreground`) });

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [],
  theme: {
    extend: {
      colors: {
        background: color('background'),
        foreground: color('foreground'),
        chrome: color('chrome'),
        sidebar: color('sidebar'),
        border: color('border'),
        input: color('input'),
        ring: color('ring'),
        attention: color('attention'),
        working: color('working'),
        primary: pair('primary'),
        secondary: pair('secondary'),
        destructive: pair('destructive'),
        muted: pair('muted'),
        accent: pair('accent'),
        popover: pair('popover'),
        card: pair('card')
      },
      fontFamily: {
        sans: ['Instrument Sans', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'Menlo', 'monospace']
      },
      fontSize: {
        xs: ['12px', '16px'],
        sm: ['13px', '18px'],
        lg: ['16px', '22px'],
        title: ['21px', { lineHeight: '26px', fontWeight: '600' }]
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)'
      }
    }
  }
};
