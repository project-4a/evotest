import React, { startTransition, useCallback, useRef } from 'react';
import { Moon, Sun } from 'lucide-react';

interface AnimatedThemeTogglerProps {
  theme: 'light' | 'dark';
  onToggle: () => void;
  duration?: number;
  showLabels?: boolean;
  size?: 'compact' | 'regular';
  className?: string;
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

export function AnimatedThemeToggler({
  theme,
  onToggle,
  duration = 340,
  showLabels = false,
  size = 'compact',
  className = '',
}: AnimatedThemeTogglerProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const transitioningRef = useRef(false);
  const isDark = theme === 'dark';

  const handleToggle = useCallback(() => {
    const button = buttonRef.current;
    const currentlyDark = document.documentElement.classList.contains('dark');
    const nextIsDark = !currentlyDark;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startViewTransition =
      typeof document !== 'undefined'
        ? (
            document as Document & {
              startViewTransition?: (cb: () => void) => ViewTransitionLike;
            }
          ).startViewTransition?.bind(document)
        : undefined;

    if (!button || !startViewTransition || prefersReducedMotion || transitioningRef.current) {
      document.documentElement.classList.toggle('dark', nextIsDark);
      onToggle();
      return;
    }

    const { top, left, width, height } = button.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    transitioningRef.current = true;

    // Signal heavy canvas backgrounds to pause rAF during the brief snapshot + clip-path reveal
    const pauseEvent = (phase: 'prepare' | 'start' | 'end') => {
      window.dispatchEvent(
        new CustomEvent('evotest:theme-transition', {
          detail: { phase, isDark: nextIsDark },
        })
      );
    };

    pauseEvent('prepare');

    // Only toggle the DOM class inside the View Transition callback — no flushSync stall!
    const transition = startViewTransition(() => {
      document.documentElement.classList.toggle('dark', nextIsDark);
      window.localStorage.setItem('evotest_theme_v1', nextIsDark ? 'dark' : 'light');
      pauseEvent('start');
    });

    let animationStarted = false;

    transition.ready
      .then(() => {
        animationStarted = true;
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {
        document.documentElement.classList.toggle('dark', nextIsDark);
      });

    transition.finished
      .catch(() => {})
      .finally(() => {
        transitioningRef.current = false;
        pauseEvent('end');
        // Sync React state AFTER the circular reveal completes so zero re-renders hitch the animation
        if (animationStarted) {
          startTransition(() => {
            onToggle();
          });
        } else {
          onToggle();
        }
      });
  }, [onToggle, duration]);

  const btnSize = size === 'compact' ? 'h-8 w-8' : 'h-9 w-9';
  const iconSize = size === 'compact' ? 'w-4 h-4' : 'w-[18px] h-[18px]';

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      {showLabels && (
        <span className="text-xs font-medium text-[#52525B] dark:text-[#A1A1AA] select-none">
          <span className="hidden dark:inline">Dark mode</span>
          <span className="inline dark:hidden">Light mode</span>
        </span>
      )}
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        aria-pressed={isDark}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className={`relative inline-flex items-center justify-center ${btnSize} rounded-full border border-black/[0.08] dark:border-white/15 bg-white dark:bg-[#111113] hover:bg-black/[0.05] dark:hover:bg-white/10 text-[#09090b] dark:text-[#FAFAFA] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#09090b] dark:focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF9F6] dark:focus-visible:ring-offset-[#09090b]`}
      >
        <Sun
          aria-hidden="true"
          className={`${iconSize} absolute text-[#FAFAFA] transition-transform duration-200 ease-out opacity-0 -rotate-90 scale-50 dark:opacity-100 dark:rotate-0 dark:scale-100`}
        />
        <Moon
          aria-hidden="true"
          className={`${iconSize} absolute text-[#09090b] transition-transform duration-200 ease-out opacity-100 rotate-0 scale-100 dark:opacity-0 dark:rotate-90 dark:scale-50`}
        />
        <span className="sr-only">Toggle theme</span>
      </button>
    </div>
  );
}

export const ThemeToggle = AnimatedThemeToggler;
