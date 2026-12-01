/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    container: {
      center: true,
      padding: '1rem',
    },
    extend: {
      colors: {
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        primary: {
          DEFAULT: 'var(--primary)',
          dark: 'var(--primary-dark)',
          foreground: 'var(--primary-foreground)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        error: {
          DEFAULT: 'var(--error)',
          light: 'var(--error-light)',
          strong: 'var(--error-strong)',
        },
        success: {
          DEFAULT: 'var(--success)',
          light: 'var(--success-light)',
          strong: 'var(--success-strong)',
        },
        warning: {
          DEFAULT: 'var(--warning)',
          light: 'var(--warning-light)',
        },
        bio: {
          DEFAULT: 'var(--bio)',
          light: 'var(--bio-light)',
        },
        chem: {
          DEFAULT: 'var(--chem)',
          light: 'var(--chem-light)',
        },
        physics: {
          DEFAULT: 'var(--physics)',
          light: 'var(--physics-light)',
        },
        ma: {
          DEFAULT: 'var(--ma)',
          light: 'var(--ma-light)',
        },
      },
      borderRadius: {
        DEFAULT: 'var(--radius)',
        sm: 'calc(var(--radius) - 4px)',
        lg: 'calc(var(--radius) + 4px)',
        xl: 'calc(var(--radius) + 8px)',
        '2xl': 'calc(var(--radius) + 16px)',
      },
      fontFamily: {
        sans: ['var(--font-plus-jakarta-sans)', 'sans-serif'],
        mono: ['IBM Plex Mono', 'monospace'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'scale-in': 'scaleIn 0.2s ease-out',
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'count-up': 'countUp 0.6s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(var(--primary-rgb), 0.3)' },
          '50%': { boxShadow: '0 0 0 12px rgba(var(--primary-rgb), 0)' },
        },
        countUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      boxShadow: {
        xs: 'var(--shadow-xs)',
        card: 'var(--shadow-sm)',
        'card-hover': '0 10px 30px rgba(var(--primary-rgb), 0.14), 0 4px 12px rgba(16, 21, 38, 0.06)',
        elevated: 'var(--shadow-md)',
        floating: 'var(--shadow-lg)',
        primary: '0 6px 20px rgba(var(--primary-rgb), 0.28)',
        accent: '0 6px 20px rgba(15, 181, 166, 0.28)',
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
};