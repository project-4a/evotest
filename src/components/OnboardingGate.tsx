import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Loader2, User } from 'lucide-react';
import { Floating3DParticles } from './Floating3DParticles';
import { AnimatedThemeToggler } from './ThemeToggle';
import IntroSequence from './IntroSequence';

export interface UserSession {
  mode: 'google' | 'github' | 'guest';
  name: string;
  email?: string;
}

interface OnboardingGateProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onComplete: (session: UserSession) => void;
  onGoogleLogin: () => Promise<void>;
  onGitHubLogin: () => Promise<void>;
  playIntro: boolean;
  introDone: boolean;
  onIntroDone: () => void;
}

export function OnboardingGate({
  theme,
  onToggleTheme,
  onComplete,
  onGoogleLogin,
  onGitHubLogin,
  playIntro,
  introDone,
  onIntroDone,
}: OnboardingGateProps) {
  const [step, setStep] = useState<'landing' | 'auth'>('landing');
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'github' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const brandRef = useRef<HTMLSpanElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const shouldRunIntro = playIntro && !introDone;
  const startedWithIntroRef = useRef(shouldRunIntro);
  const [revealed, setRevealed] = useState(!shouldRunIntro);

  const particleColor = theme === 'dark' ? '#FFFFFF' : '#09090b';

  const getRevealStyle = (delayMs: number): React.CSSProperties | undefined => {
    if (!startedWithIntroRef.current || introDone) return undefined;
    if (!revealed) {
      return {
        opacity: 0,
        transform: 'translate3d(0, 20px, 0)',
        filter: 'blur(7px)',
        pointerEvents: 'none',
      };
    }
    return {
      opacity: 1,
      transform: 'translate3d(0, 0, 0)',
      filter: 'blur(0px)',
      transition: 'opacity 1s ease-out, transform 1s ease-out, filter 1s ease-out',
      transitionDelay: `${delayMs}ms`,
    };
  };

  const handleOAuth = async (provider: 'google' | 'github') => {
    setError(null);
    setLoadingProvider(provider);
    try {
      if (provider === 'google') {
        await onGoogleLogin();
      } else {
        await onGitHubLogin();
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : `Failed to sign in with ${provider === 'google' ? 'Google' : 'GitHub'}.`;
      setError(msg);
    } finally {
      setLoadingProvider(null);
    }
  };

  const handleGuest = () => {
    onComplete({
      mode: 'guest',
      name: 'Guest User',
    });
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#FAF9F6] text-[#09090b] dark:bg-[#09090b] dark:text-[#FAFAFA]">
      <Floating3DParticles color={particleColor} count={180} />

      {/* Top minimal chrome: brand wordmark + Dark/Light theme toggle */}
      <header className="pointer-events-auto fixed inset-x-0 top-0 z-20 flex h-16 items-center justify-between px-6 sm:px-10">
        <span
          ref={brandRef}
          className="font-display text-sm font-semibold tracking-tight text-[#09090b] dark:text-[#FAFAFA]"
        >
          EvoTest
        </span>
        <div style={getRevealStyle(0)}>
          <AnimatedThemeToggler theme={theme} onToggle={onToggleTheme} size="compact" />
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {step === 'landing' ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex max-w-3xl flex-col items-center gap-6 px-6 text-center"
          >
            <h1
              style={getRevealStyle(100)}
              className="font-display max-w-3xl text-4xl font-bold tracking-tight text-[#09090b] dark:text-[#FAFAFA] sm:text-6xl sm:leading-[1.06]"
            >
              Verify code before it ships.
            </h1>

            <p
              style={getRevealStyle(200)}
              className="max-w-xl text-base leading-relaxed text-[#52525B] dark:text-[#A1A1AA] sm:text-lg"
            >
              Autonomous Security, Code Optimisation, and Functional QA agents working together
              with dual-memory verification and interactive patch review.
            </p>

            <button
              ref={buttonRef}
              type="button"
              onClick={() => setStep('auth')}
              className="mt-2 inline-flex h-12 items-center gap-2.5 rounded-xl bg-[#09090b] px-7 text-sm font-medium text-white transition-all hover:bg-zinc-800 active:scale-[0.98] dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#09090b] dark:focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF9F6] dark:focus-visible:ring-offset-[#09090b]"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="auth"
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-md px-6"
          >
            <div className="rounded-2xl border border-black/[0.08] bg-white/80 p-8 shadow-2xl shadow-black/[0.06] backdrop-blur-md dark:border-white/10 dark:bg-[#111113]/85 dark:shadow-black/50">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep('landing');
                }}
                className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] transition-colors hover:text-[#09090b] dark:text-[#A1A1AA] dark:hover:text-[#FAFAFA] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>

              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#09090b] dark:text-[#FAFAFA]">
                Continue to EvoTest
              </h2>
              <p className="mt-1.5 text-sm text-[#52525B] dark:text-[#A1A1AA]">
                Sign in to sync sessions across devices, or enter right away as a guest.
              </p>

              {error && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <div className="mt-6 flex flex-col gap-3">
                {/* Primary: Continue with Google */}
                <button
                  type="button"
                  disabled={loadingProvider !== null}
                  onClick={() => handleOAuth('google')}
                  className="flex h-11 w-full items-center justify-center gap-3 rounded-xl bg-[#09090b] px-4 text-sm font-medium text-white transition-all hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-[#09090b] dark:hover:bg-zinc-200 cursor-pointer"
                >
                  {loadingProvider === 'google' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="currentColor"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="currentColor"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                  )}
                  {loadingProvider === 'google' ? 'Connecting...' : 'Continue with Google'}
                </button>

                {/* Secondary: Continue with GitHub */}
                <button
                  type="button"
                  disabled={loadingProvider !== null}
                  onClick={() => handleOAuth('github')}
                  className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-black/15 bg-black/[0.03] px-4 text-sm font-medium text-[#09090b] transition-colors hover:bg-black/[0.07] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-[#FAFAFA] dark:hover:bg-white/10 cursor-pointer"
                >
                  {loadingProvider === 'github' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fillRule="evenodd"
                        clipRule="evenodd"
                        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                      />
                    </svg>
                  )}
                  {loadingProvider === 'github' ? 'Connecting...' : 'Continue with GitHub'}
                </button>

                {/* Divider */}
                <div className="relative my-2 flex items-center">
                  <div className="flex-grow border-t border-black/[0.08] dark:border-white/10" />
                  <span className="mx-3 text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-500">
                    or
                  </span>
                  <div className="flex-grow border-t border-black/[0.08] dark:border-white/10" />
                </div>

                {/* Guest Mode */}
                <button
                  type="button"
                  disabled={loadingProvider !== null}
                  onClick={handleGuest}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-transparent bg-black/[0.04] px-4 text-sm font-medium text-[#52525B] transition-colors hover:border-black/10 hover:text-[#09090b] disabled:opacity-50 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-white/10 dark:hover:text-[#FAFAFA] cursor-pointer"
                >
                  <User className="h-4 w-4" />
                  Continue as Guest
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {shouldRunIntro && (
        <IntroSequence
          brandRef={brandRef}
          buttonRef={buttonRef}
          onReveal={() => setRevealed(true)}
          onDone={onIntroDone}
        />
      )}
    </div>
  );
}
