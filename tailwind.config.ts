import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Background colors
        'bg-primary': 'var(--bg-primary)',
        'bg-secondary': 'var(--bg-secondary)',
        'bg-tertiary': 'var(--bg-tertiary)',
        'bg-hover': 'var(--bg-hover)',

        // Text colors
        'text-primary': 'var(--text-primary)',
        'text-secondary': 'var(--text-secondary)',
        'text-muted': 'var(--text-muted)',
        'text-white': 'var(--text-white)',

        // Accent colors
        'accent-blue': 'var(--accent-blue)',
        'accent-green': 'var(--accent-green)',
        'accent-red': 'var(--accent-red)',
        'accent-yellow': 'var(--accent-yellow)',
        'accent-orange': 'var(--accent-orange)',

        // UI colors
        'ui-border': 'var(--ui-border)',
        'ui-border-light': 'var(--ui-border-light)',
        'ui-divider': 'var(--ui-divider)',
        'ui-input-border': 'var(--ui-input-border)',
        'ui-button-primary': 'var(--ui-button-primary)',
        'ui-terminal-prompt': 'var(--ui-terminal-prompt)',

        // Status colors
        'status-todo': 'var(--status-todo)',
        'status-in-progress': 'var(--status-in-progress)',
        'status-complete': 'var(--status-complete)',
        'status-failed': 'var(--status-failed)',
        'status-working': 'var(--status-working)',
        'status-idle': 'var(--status-idle)',
        'status-connected': 'var(--status-connected)',
        'status-stale': 'var(--status-stale)',
        'status-disconnected': 'var(--status-disconnected)',

        // Priority colors
        'priority-high': 'var(--priority-high)',
        'priority-medium': 'var(--priority-medium)',
        'priority-low': 'var(--priority-low)',
      },
      spacing: {
        'icon-rail': 'var(--icon-rail-width)',
        'detail-panel': 'var(--detail-panel-width)',
        'task-detail': 'var(--task-detail-panel-width)',
        'icon': 'var(--icon-size)',
        'icon-btn': 'var(--icon-button-size)',
        'avatar-sm': 'var(--avatar-small)',
        'avatar-md': 'var(--avatar-medium)',
        'status-sm': 'var(--status-dot-small)',
        'status-md': 'var(--status-dot-medium)',
        'status-lg': 'var(--status-dot-large)',
      },
      borderRadius: {
        'sm': 'var(--radius-sm)',
        'md': 'var(--radius-md)',
        'lg': 'var(--radius-lg)',
        'xl': 'var(--radius-xl)',
      },
      fontSize: {
        'xs': '10px',
        'sm': '11px',
        'base': '12px',
        'md': '13px',
        'lg': '14px',
        'xl': '20px',
      },
      fontFamily: {
        'mono': ['ui-monospace', 'SFMono-Regular', '"SF Mono"', 'Menlo', 'Consolas', '"Liberation Mono"', 'monospace'],
      },
      lineHeight: {
        'tight': '1',
        'normal': '1.5',
        'relaxed': '1.6',
      },
    },
  },
  plugins: [],
};

export default config;
