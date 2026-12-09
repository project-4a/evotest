import React, { useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';

interface AnimatedThemeTogglerProps {
  theme: 'light' | 'dark';
  onToggle: () => void;
  duration?: number;
  showLabels?: boolean;
  size?: 'compact' | 'regular';
  className?: string;
}

export function AnimatedThemeToggler({
  theme,
  onToggle,
  duration = 450,
  showLabels = false,
  size = 'compact',
  className = '',
}: AnimatedThemeTogglerProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const isDark = theme === 'dark';

  const handleToggle = useCallback(async () => {
    const button = buttonRef.current;
    const nextIsDark = !isDark;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startViewTransition =
      typeof document !== 'undefined'
        ? (
            document as Document & {
              startViewTransition?: (cb: () => void) => { ready: Promise<void> };
            }
          ).startViewTransition?.bind(document)
        : undefined;

    if (!button || !startViewTransition || prefersReducedMotion) {
      const root = document.documentElement;
      root.classList.add('theme-transitioning');
      onToggle();
      window.setTimeout(() => {
        root.classList.remove('theme-transitioning');
      }, 280);
      return;
    }

    const { top, left, width, height } = button.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = startViewTransition(() => {
      document.documentElement.classList.toggle('dark', nextIsDark);
      flushSync(() => {
        onToggle();
      });
    });

    await transition.ready;

    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${maxRadius}px at ${x}px ${y}px)`,
        ],
      },
      {
        duration,
        easing: 'ease-in-out',
        pseudoElement: '::view-transition-new(root)',
      }
    );
  }, [isDark, onToggle, duration]);

  const btnSize = size === 'compact' ? 'h-8 w-8' : 'h-9 w-9';
  const iconSize = size === 'compact' ? 'w-4 h-4' : 'w-[18px] h-[18px]';

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      {showLabels && (
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300 select-none">
          {isDark ? 'Dark mode' : 'Light mode'}
        </span>
      )}
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        aria-pressed={isDark}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className={`relative inline-flex items-center justify-center ${btnSize} rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#0F1420]`}
      >
        <Sun
          aria-hidden="true"
          className={`${iconSize} absolute text-amber-500 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDark ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-50'
          }`}
        />
        <Moon
          aria-hidden="true"
          className={`${iconSize} absolute text-slate-700 dark:text-blue-300 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDark ? 'opacity-0 rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100'
          }`}
        />
        <span className="sr-only">Toggle theme</span>
      </button>
    </div>
  );
}

export const ThemeToggle = AnimatedThemeToggler;
