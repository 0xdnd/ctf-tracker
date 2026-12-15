import tailwindAnimate from 'tailwindcss-animate';
import plugin from 'tailwindcss/plugin';

/** @type {import('tailwindcss').Config} */
export default {
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: 'rgb(var(--cyber-bg) / <alpha-value>)',
          card: 'rgb(var(--cyber-card) / <alpha-value>)',
          cardHover: 'rgb(var(--cyber-card-hover) / <alpha-value>)',
          'card-hover': 'rgb(var(--cyber-card-hover) / <alpha-value>)',
          border: 'rgb(var(--cyber-border) / <alpha-value>)',
          borderGlow: 'rgb(var(--cyber-border-glow) / <alpha-value>)',
          'border-glow': 'rgb(var(--cyber-border-glow) / <alpha-value>)',
          emerald: 'rgb(var(--cyber-emerald, 16 185 129) / <alpha-value>)',
          crimson: 'rgb(var(--cyber-crimson, 239 68 68) / <alpha-value>)',
          cyan: 'rgb(var(--cyber-cyan, 0 240 255) / <alpha-value>)',
          primary: 'rgb(var(--cyber-cyan, 0 240 255) / <alpha-value>)',
          purple: 'rgb(var(--cyber-purple, 168 85 247) / <alpha-value>)',
          amber: 'rgb(var(--cyber-amber, 245 158 11) / <alpha-value>)',
          neonGreen: 'rgb(var(--cyber-neon, 159 239 0) / <alpha-value>)',
          neonLime: '#9fef00',
          oledBlack: '#000000',
          muted: 'rgb(var(--cyber-muted) / <alpha-value>)',
          text: 'rgb(var(--cyber-text) / <alpha-value>)',
          code: 'rgb(var(--cyber-code) / <alpha-value>)',
          box: 'rgb(var(--cyber-box, 159 239 0) / <alpha-value>)',
        },
        htb: {
          lime: '#9fef00',
          black: '#000000',
          card: '#0b1015',
          elevated: '#121820',
          sunken: '#05070a',
          hover: '#16202c',
          border: '#1c2633',
          borderStrong: '#2a3a4e',
        },
        diff: {
          'very-easy': 'rgb(var(--diff-very-easy, 6 182 212) / <alpha-value>)',
          easy: 'rgb(var(--diff-easy, 16 185 129) / <alpha-value>)',
          medium: 'rgb(var(--diff-medium, 245 158 11) / <alpha-value>)',
          hard: 'rgb(var(--diff-hard, 244 63 94) / <alpha-value>)',
          insane: 'rgb(var(--diff-insane, 168 85 247) / <alpha-value>)',
        },
        callout: {
          'info-fg': 'rgb(var(--callout-info-fg) / <alpha-value>)',
          'info-bg': 'rgb(var(--callout-info-bg) / <alpha-value>)',
          'info-border': 'rgb(var(--callout-info-border) / <alpha-value>)',
          'tip-fg': 'rgb(var(--callout-tip-fg) / <alpha-value>)',
          'tip-bg': 'rgb(var(--callout-tip-bg) / <alpha-value>)',
          'tip-border': 'rgb(var(--callout-tip-border) / <alpha-value>)',
          'warn-fg': 'rgb(var(--callout-warn-fg) / <alpha-value>)',
          'warn-bg': 'rgb(var(--callout-warn-bg) / <alpha-value>)',
          'warn-border': 'rgb(var(--callout-warn-border) / <alpha-value>)',
          'danger-fg': 'rgb(var(--callout-danger-fg) / <alpha-value>)',
          'danger-bg': 'rgb(var(--callout-danger-bg) / <alpha-value>)',
          'danger-border': 'rgb(var(--callout-danger-border) / <alpha-value>)',
          'success-fg': 'rgb(var(--callout-success-fg) / <alpha-value>)',
          'success-bg': 'rgb(var(--callout-success-bg) / <alpha-value>)',
          'success-border': 'rgb(var(--callout-success-border) / <alpha-value>)',
        },
        // Categorical badge tokens: text-cat-N-fg / bg-cat-N-bg / border-cat-N-border (N = 1..8)
        'cat-1-fg': 'rgb(var(--cat-1-fg) / <alpha-value>)',
        'cat-1-bg': 'rgb(var(--cat-1-bg) / <alpha-value>)',
        'cat-1-border': 'rgb(var(--cat-1-border) / <alpha-value>)',
        'cat-2-fg': 'rgb(var(--cat-2-fg) / <alpha-value>)',
        'cat-2-bg': 'rgb(var(--cat-2-bg) / <alpha-value>)',
        'cat-2-border': 'rgb(var(--cat-2-border) / <alpha-value>)',
        'cat-3-fg': 'rgb(var(--cat-3-fg) / <alpha-value>)',
        'cat-3-bg': 'rgb(var(--cat-3-bg) / <alpha-value>)',
        'cat-3-border': 'rgb(var(--cat-3-border) / <alpha-value>)',
        'cat-4-fg': 'rgb(var(--cat-4-fg) / <alpha-value>)',
        'cat-4-bg': 'rgb(var(--cat-4-bg) / <alpha-value>)',
        'cat-4-border': 'rgb(var(--cat-4-border) / <alpha-value>)',
        'cat-5-fg': 'rgb(var(--cat-5-fg) / <alpha-value>)',
        'cat-5-bg': 'rgb(var(--cat-5-bg) / <alpha-value>)',
        'cat-5-border': 'rgb(var(--cat-5-border) / <alpha-value>)',
        'cat-6-fg': 'rgb(var(--cat-6-fg) / <alpha-value>)',
        'cat-6-bg': 'rgb(var(--cat-6-bg) / <alpha-value>)',
        'cat-6-border': 'rgb(var(--cat-6-border) / <alpha-value>)',
        'cat-7-fg': 'rgb(var(--cat-7-fg) / <alpha-value>)',
        'cat-7-bg': 'rgb(var(--cat-7-bg) / <alpha-value>)',
        'cat-7-border': 'rgb(var(--cat-7-border) / <alpha-value>)',
        'cat-8-fg': 'rgb(var(--cat-8-fg) / <alpha-value>)',
        'cat-8-bg': 'rgb(var(--cat-8-bg) / <alpha-value>)',
        'cat-8-border': 'rgb(var(--cat-8-border) / <alpha-value>)',
        // Syntax highlighting tokens (render on bg-surface-inverse): text-syntax-keyword etc.
        syntax: {
          keyword: 'rgb(var(--syntax-keyword) / <alpha-value>)',
          string: 'rgb(var(--syntax-string) / <alpha-value>)',
          number: 'rgb(var(--syntax-number) / <alpha-value>)',
          flag: 'rgb(var(--syntax-flag) / <alpha-value>)',
          variable: 'rgb(var(--syntax-variable) / <alpha-value>)',
          comment: 'rgb(var(--syntax-comment) / <alpha-value>)',
        },
        surface: {
          inverse: 'rgb(var(--surface-inverse) / <alpha-value>)',
          'inverse-elevated': 'rgb(var(--surface-inverse-elevated) / <alpha-value>)',
          base: 'rgb(var(--surface-base) / <alpha-value>)',
          card: 'rgb(var(--surface-card) / <alpha-value>)',
          elevated: 'rgb(var(--surface-elevated) / <alpha-value>)',
          sunken: 'rgb(var(--surface-sunken) / <alpha-value>)',
          hover: 'rgb(var(--surface-hover) / <alpha-value>)',
          active: 'rgb(var(--surface-active) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--border-accent) / <alpha-value>)',
          hover: 'rgb(var(--accent-hover) / <alpha-value>)',
          active: 'rgb(var(--accent-active) / <alpha-value>)',
          muted: 'rgb(var(--border-accent) / 0.15)',
          lime: '#9fef00',
          azure: '#0ea5e9',
        },
      },
      textColor: {
        primary: 'rgb(var(--text-primary) / <alpha-value>)',
        secondary: 'rgb(var(--text-secondary) / <alpha-value>)',
        muted: 'rgb(var(--text-muted) / <alpha-value>)',
        tertiary: 'rgb(var(--text-tertiary) / <alpha-value>)',
        dim: 'rgb(var(--text-dim) / <alpha-value>)',
        accent: 'rgb(var(--border-accent) / <alpha-value>)',
        'on-accent': 'rgb(var(--accent-fg) / <alpha-value>)',
        'on-inverse': 'rgb(var(--text-on-inverse) / <alpha-value>)',
        'on-inverse-muted': 'rgb(var(--text-on-inverse-muted) / <alpha-value>)',
      },
      borderColor: {
        subtle: 'rgb(var(--border-subtle) / <alpha-value>)',
        strong: 'rgb(var(--border-strong) / <alpha-value>)',
        accent: 'rgb(var(--border-accent) / <alpha-value>)',
        inverse: 'rgb(var(--border-inverse) / <alpha-value>)',
      },
      borderRadius: {
        '2xs': '2px',
        xs: 'var(--radius-xs, 4px)',
        sm: 'var(--radius-sm, 6px)',
        md: 'var(--radius-md, 8px)',
        lg: 'var(--radius-lg, 12px)',
        xl: 'var(--radius-xl, 16px)',
        '2xl': '20px',
        '3xl': '24px',
      },
      transitionDuration: {
        100: '100ms',
        150: '150ms',
        fast: 'var(--duration-fast)',
        normal: 'var(--duration-normal)',
        slow: 'var(--duration-slow)',
        layout: 'var(--duration-layout)',
      },
      transitionTimingFunction: {
        'out': 'var(--ease-out)',
        'in': 'var(--ease-in)',
        'in-out': 'var(--ease-in-out)',
        'drawer': 'var(--ease-drawer)',
        'micro': 'var(--ease-micro)',
      },
      transitionProperty: {
        'transform-colors': 'transform, background-color, border-color, color',
        'interactive': 'transform, background-color, border-color, color, box-shadow',
        'width-colors': 'width, background-color, border-color',
        'opacity-colors': 'opacity, background-color, border-color, color',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      // Semantic z-index scale. Maps the layering already in use; existing
      // numeric z-* usages are untouched and migrate to these over time.
      //   z-10   raised      in-flow stacking (cards, select trigger)
      //   z-20   sticky      sticky headers / toolbars (existing z-20/30/40)
      //   z-50   overlay     existing z-50 modals and panels
      //   z-70   dropdown    open select trigger; menus use z-[100] today
      //   z-100  modal       MachineDetail, NewMachine, FilterDrawer
      //   z-110  modalNested profile/report modals opened over a modal
      //   z-120  drawer      side drawers, showcase
      //   z-130  popover     tooltips; above every modal/drawer
      //   z-300  critical    confirm/consent dialogs (z-[300], z-[320])
      //   z-9999 toast       toasts stay above everything
      zIndex: {
        raised: '10',
        sticky: '20',
        overlay: '50',
        dropdown: '70',
        modal: '100',
        modalNested: '110',
        drawer: '120',
        popover: '130',
        critical: '300',
        toast: '9999',
      },
      boxShadow: {
        'xs': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        'sm': '0 1px 3px 0 rgba(0, 0, 0, 0.08), 0 1px 2px -1px rgba(0, 0, 0, 0.05)',
        'hairline': 'inset 0 1px 0 var(--hairline-sheen), 0 0 0 1px var(--hairline)',
        'card-light': '0 1px 2px 0 rgba(0, 0, 0, 0.05), 0 0 0 1px rgba(0, 0, 0, 0.04)',
        'elevated-light': '0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04)',
        'card-dark': 'inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 0 0 1px rgba(255, 255, 255, 0.03)',
        'elevated-dark': 'inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 16px 36px -8px rgba(0, 0, 0, 0.6)',
        machined: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 0 0 1px rgba(255,255,255,0.03)',
        'machined-panel': 'inset 0 1px 0 rgba(255,255,255,0.06), 0 0 0 1px rgba(255,255,255,0.03)',
        'machined-subtle': 'inset 0 1px 0 rgba(255,255,255,0.04), 0 0 0 1px rgba(255,255,255,0.02)',
        'glow-emerald': 'none',
        'glow-crimson': 'none',
        'glow-cyan': 'none',
        'glow-primary': 'none',
        'glow-box': 'none',
        'glow-purple': 'none',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'scanline': 'scanline 8s linear infinite',
        'fade-in': 'fadeIn 150ms var(--ease-out)',
        'fadeIn': 'fadeIn 150ms var(--ease-out)',
      },
      keyframes: {
        scanline: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(1000%)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      }
    },
  },
  plugins: [
    tailwindAnimate,
    plugin(({ addVariant }) => {
      addVariant('touch', '@media (hover: none)');
    }),
  ],
}
