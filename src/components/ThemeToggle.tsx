import React, { useCallback } from 'react';
import { Moon, Sun } from 'lucide-react';

interface AnimatedThemeTogglerProps {
  theme: 'light' | 'dark';
  onToggle: () => void;
  showLabels?: boolean;
  size?: 'compact' | 'regular';
  className?: string;
}

export function AnimatedThemeToggler({
  theme,
  onToggle,
  showLabels = false,
  size = 'compact',
  className = '',
}: AnimatedThemeTogglerProps) {
  const isDark = theme === 'dark';

  const handleToggle = useCallback(() => {
    const nextIsDark = !isDark;
    const root = document.documentElement;
    // Apply the theme class immediately on the same frame so there is zero paint lag
    root.classList.toggle('dark', nextIsDark);
    onToggle();
  }, [isDark, onToggle]);

  const btnSize = size === 'compact' ? 'h-8 w-8' : 'h-9 w-9';
  const iconSize = size === 'compact' ? 'w-4 h-4' : 'w-[18px] h-[18px]';

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      {showLabels && (
        <span className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] select-none">
          {isDark ? 'Dark mode' : 'Light mode'}
        </span>
      )}
      <button
        type="button"
        onClick={handleToggle}
        aria-pressed={isDark}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className={`relative inline-flex items-center justify-center ${btnSize} rounded-full border border-black/[0.08] dark:border-white/15 bg-white dark:bg-[#111113] hover:bg-black/[0.05] dark:hover:bg-white/10 text-[#09090b] dark:text-[#FAFAFA] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#09090b] dark:focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF9F6] dark:focus-visible:ring-offset-[#09090b]`}
      >
        <Sun
          aria-hidden="true"
          className={`${iconSize} absolute text-[#FAFAFA] transition-transform duration-200 ease-out ${
            isDark ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-50'
          }`}
        />
        <Moon
          aria-hidden="true"
          className={`${iconSize} absolute text-[#09090b] transition-transform duration-200 ease-out ${
            isDark ? 'opacity-0 rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100'
          }`}
        />
        <span className="sr-only">Toggle theme</span>
      </button>
    </div>
  );
}

export const ThemeToggle = AnimatedThemeToggler;
