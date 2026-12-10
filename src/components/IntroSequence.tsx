import React, { useEffect, useLayoutEffect, useRef } from "react";

type ElRef = { current: HTMLElement | null };

type Props = {
  /** The "EvoTest" logo text in the navbar. The typed word flies to it when present. */
  brandRef?: ElRef;
  /** The morph target (the "Get Started" button when logged out, or the active sidebar item when logged in). */
  buttonRef?: ElRef;
  /** Optional DOM selector fallback used if buttonRef is not yet populated when mounting. */
  targetSelector?: string;
  /** Called mid-animation: start fading the rest of the page in (headline, subtitle, theme toggle, or dashboard). */
  onReveal?: () => void;
  /** Called when the intro is finished: unmount this component. */
  onDone?: () => void;
  word?: string;
};

const MORPH_MS = 1150;
const EASE = "cubic-bezier(.7,0,.25,1)";

const CSS = `
.evo-intro{position:fixed;inset:0;z-index:9999;pointer-events:none;display:flex;align-items:center;justify-content:center}
.evo-line{position:relative;display:inline-block;max-width:94vw;font-size:clamp(60px,17vw,160px);line-height:1;font-weight:800;letter-spacing:-.07em;white-space:nowrap}
.evo-ghost{visibility:hidden}
.evo-live{position:absolute;left:0;top:0;bottom:0;display:flex;align-items:center}
.evo-word{display:inline-block}
.evo-ch{display:inline-block;animation:evoIn .4s cubic-bezier(.16,1,.3,1) both}
@keyframes evoIn{from{opacity:0;transform:translate3d(0,.1em,0);filter:blur(6px)}to{opacity:1;transform:none;filter:blur(0)}}
.evo-cursor{position:relative;flex:0 0 auto;width:5px;height:.86em;margin-left:12px;border-radius:1px}
.evo-halo{position:absolute;left:50%;top:50%;width:3.2em;height:2.6em;transform:translate(-50%,-50%);filter:blur(10px);pointer-events:none;z-index:-1}
.evo-blink{animation:evoPulse 1.1s ease-in-out infinite}
@keyframes evoPulse{0%,40%{opacity:1}60%,90%{opacity:.08}100%{opacity:1}}
.evo-target-hold,.evo-target-hold *{color:transparent!important}
.evo-target-reveal,.evo-target-reveal *{transition:color .42s ease!important}
`;

/**
 * Plays the startup typing intro on every page load (both logged-in and logged-out),
 * without reading or writing any intro-seen storage flags or touching auth data.
 */
export function shouldPlayIntro(): boolean {
  return true;
}

function isUsableBg(bg: string | null | undefined): bg is string {
  return Boolean(bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent");
}

function scrollTargetIntoView(el: HTMLElement) {
  try {
    el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" as ScrollBehavior });
  } catch {
    try {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    } catch {
      // Ignore if scrolling is unavailable
    }
  }
}

export default function IntroSequence({
  brandRef,
  buttonRef,
  targetSelector,
  onReveal,
  onDone,
  word = "EvoTest",
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLSpanElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const haloRef = useRef<HTMLElement>(null);
  const heldTargetRef = useRef<HTMLElement | null>(null);

  const resolveTarget = (): HTMLElement | null => {
    if (buttonRef?.current && buttonRef.current.isConnected) {
      return buttonRef.current;
    }
    if (targetSelector && typeof document !== "undefined") {
      const el = document.querySelector<HTMLElement>(targetSelector);
      if (el) return el;
    }
    return null;
  };

  const holdTarget = (el: HTMLElement | null) => {
    if (!el) return;
    if (heldTargetRef.current && heldTargetRef.current !== el) {
      const prev = heldTargetRef.current;
      prev.style.visibility = "";
      prev.style.color = "";
      prev.style.transition = "";
      prev.classList.remove("evo-target-hold", "evo-target-reveal");
    }
    heldTargetRef.current = el;
    el.style.visibility = "hidden";
    el.style.color = "transparent";
    el.classList.remove("evo-target-reveal");
    el.classList.add("evo-target-hold");
  };

  // Hide the real logo + target before first paint so they never flash.
  useLayoutEffect(() => {
    const brand = brandRef?.current ?? null;
    if (brand) brand.style.opacity = "0";
    holdTarget(resolveTarget());
  }, []);

  useEffect(() => {
    const root = rootRef.current!, line = lineRef.current!, wordEl = wordRef.current!;
    const cursor = cursorRef.current!, halo = haloRef.current!;
    const brand = brandRef?.current ?? null;
    const timers: number[] = [];
    const anims: Animation[] = [];
    let rafId: number | null = null;
    const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };

    const restore = () => {
      if (brand) { brand.style.opacity = ""; brand.style.transition = ""; }
      const target = heldTargetRef.current ?? resolveTarget();
      if (target) {
        target.style.visibility = "";
        target.style.color = "";
        target.style.transition = "";
        target.classList.remove("evo-target-hold", "evo-target-reveal");
      }
      heldTargetRef.current = null;
      document.body.style.overflow = "";
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      restore(); onReveal?.(); onDone?.();
      return;
    }

    document.body.style.overflow = "hidden";

    // Match the site's own look: logo font + color, target background color + radius.
    const bodyCS = getComputedStyle(document.body);
    const brandCS = brand ? getComputedStyle(brand) : null;
    line.style.fontFamily = brandCS
      ? brandCS.fontFamily
      : '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    line.style.color = brandCS ? brandCS.color : bodyCS.color;

    const applyCursorLook = (targetEl: HTMLElement | null) => {
      const targetCS = targetEl ? getComputedStyle(targetEl) : null;
      const bg = isUsableBg(targetCS?.backgroundColor) ? targetCS!.backgroundColor : bodyCS.color;
      const [r, g, b] = (bg.match(/[\d.]+/g) || ["255", "255", "255"]).map(Number);
      const glow = `0 0 6px 1px rgba(${r},${g},${b},.95), 0 0 18px 4px rgba(${r},${g},${b},.55), 0 0 42px 10px rgba(${r},${g},${b},.35)`;
      const off = `0 0 0 0 rgba(${r},${g},${b},0), 0 0 0 0 rgba(${r},${g},${b},0), 0 0 0 0 rgba(${r},${g},${b},0)`;
      cursor.style.background = bg;
      cursor.style.boxShadow = glow;
      halo.style.background = `radial-gradient(closest-side, rgba(${r},${g},${b},.30), rgba(${r},${g},${b},.10) 45%, transparent 72%)`;
      wordEl.style.textShadow = `0 0 30px rgba(${r},${g},${b},.18)`;
      return { bg, glow, off };
    };

    let initialTarget = resolveTarget();
    if (initialTarget) holdTarget(initialTarget);
    let cursorLook = applyCursorLook(initialTarget);

    // If the sidebar/target mounts a frame later, wait for it so it's held and styled cleanly.
    if (!initialTarget && (buttonRef || targetSelector)) {
      let attempts = 0;
      const waitForTarget = () => {
        const found = resolveTarget();
        if (found) {
          initialTarget = found;
          holdTarget(found);
          cursorLook = applyCursorLook(found);
          rafId = null;
          return;
        }
        if (++attempts < 30) {
          rafId = window.requestAnimationFrame(waitForTarget);
        }
      };
      rafId = window.requestAnimationFrame(waitForTarget);
    }

    let n = 0;
    const gap = () => 120 + Math.random() * 90; // human-ish typing rhythm

    const type = () => {
      if (n < word.length) {
        cursor.classList.remove("evo-blink"); // solid + fully lit while typing
        const s = document.createElement("span");
        s.className = "evo-ch";
        s.textContent = word[n++];
        wordEl.appendChild(s);
        later(type, gap());
      } else {
        cursor.classList.add("evo-blink");    // breathe for a beat
        later(finishIntro, 1000);
      }
    };

    const finishIntro = () => {
      const btn = resolveTarget();
      if (btn) {
        holdTarget(btn);
        scrollTargetIntoView(btn);
      }

      const bt = btn ? btn.getBoundingClientRect() : null;
      const hasVisibleTarget = Boolean(btn && bt && bt.width > 0 && bt.height > 0);

      // Fallback when no visible target exists (e.g. closed mobile drawer): normal fade-in of the page.
      if (!hasVisibleTarget || !btn || !bt) {
        cursor.classList.remove("evo-blink");
        cursor.getAnimations().forEach(a => a.cancel());
        onReveal?.();
        anims.push(
          line.animate(
            [
              { opacity: 1, transform: "scale(1)", filter: "blur(0px)" },
              { opacity: 0, transform: "scale(0.96)", filter: "blur(6px)" },
            ],
            { duration: 550, easing: "ease-out", fill: "forwards" }
          )
        );
        later(() => {
          restore();
          root.style.display = "none";
          onDone?.();
        }, 580);
        return;
      }

      // Read exact live computed styles from the target element (no hardcoded colors).
      const btnCS = getComputedStyle(btn);
      const targetBg = isUsableBg(btnCS.backgroundColor) ? btnCS.backgroundColor : cursorLook.bg;
      const [tr, tg, tb] = (targetBg.match(/[\d.]+/g) || ["255", "255", "255"]).map(Number);
      const targetOff = `0 0 0 0 rgba(${tr},${tg},${tb},0), 0 0 0 0 rgba(${tr},${tg},${tb},0), 0 0 0 0 rgba(${tr},${tg},${tb},0)`;
      const radius = btnCS.borderRadius;

      const cr = cursor.getBoundingClientRect();
      const fs = getComputedStyle(line).fontSize;
      cursor.classList.remove("evo-blink");
      cursor.getAnimations().forEach(a => a.cancel());

      // Free the cursor from the word so it can travel on its own.
      Object.assign(cursor.style, {
        position: "fixed", left: cr.left + "px", top: cr.top + "px",
        width: cr.width + "px", height: cr.height + "px", margin: "0", fontSize: fs,
      });

      const opts: KeyframeAnimationOptions = { duration: MORPH_MS, easing: EASE, fill: "forwards" };

      // 1) cursor grows into the target's exact rectangle & computed colors; glow dies as it lands
      anims.push(cursor.animate([
        {
          left: cr.left + "px",
          top: cr.top + "px",
          width: cr.width + "px",
          height: cr.height + "px",
          borderRadius: "1px",
          backgroundColor: cursorLook.bg,
          boxShadow: cursorLook.glow,
        },
        {
          left: bt.left + "px",
          top: bt.top + "px",
          width: bt.width + "px",
          height: bt.height + "px",
          borderRadius: radius,
          backgroundColor: targetBg,
          boxShadow: targetOff,
        },
      ], opts));
      anims.push(halo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MORPH_MS * 0.7, easing: "ease-out", fill: "forwards" }));

      // 2) typed word keeps its exact existing behavior: glides to navbar logo when present, dissolves when not
      const brandRect = brand ? brand.getBoundingClientRect() : null;
      const hasVisibleBrand = Boolean(brand && brandRect && brandRect.width > 0 && brandRect.height > 0);
      if (hasVisibleBrand && brand && brandRect) {
        const w = wordEl.getBoundingClientRect();
        const s = brandRect.width / w.width;
        const dx = brandRect.left + brandRect.width / 2 - (w.left + w.width / 2);
        const dy = brandRect.top + brandRect.height / 2 - (w.top + w.height / 2);
        anims.push(wordEl.animate([
          { transform: "none" },
          { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
        ], opts));
      } else {
        anims.push(wordEl.animate([
          { opacity: 1, transform: "scale(1)", filter: "blur(0px)" },
          { opacity: 0, transform: "scale(0.96)", filter: "blur(6px)" },
        ], { duration: 550, easing: "ease-out", fill: "forwards" }));
      }

      // 3) rest of the page and other sidebar items rise/fade in while this travels
      later(() => onReveal?.(), 300);

      // 4) landing: swap in the real target with no visible seam, then fade icon + label back in (~0.42s)
      later(() => {
        if (hasVisibleBrand && brand) {
          brand.style.transition = "opacity .35s ease";
          brand.style.opacity = "1";
          anims.push(wordEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: "forwards" }));
        }
        btn.style.visibility = "visible";
        cursor.style.display = "none";
        btn.classList.remove("evo-target-hold");
        btn.classList.add("evo-target-reveal");
        btn.style.transition = "color .42s ease";
        btn.style.color = "";
        later(() => { restore(); root.style.display = "none"; onDone?.(); }, 600);
      }, MORPH_MS);
    };

    later(type, 600);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      timers.forEach(clearTimeout);
      anims.forEach(a => a.cancel());
      wordEl.textContent = "";
      restore();
    };
  }, []);

  return (
    <div ref={rootRef} className="evo-intro" aria-hidden="true">
      <style>{CSS}</style>
      <div ref={lineRef} className="evo-line">
        <span className="evo-ghost">{word}</span>
        <span className="evo-live">
          <span ref={wordRef} className="evo-word" />
          <span ref={cursorRef} className="evo-cursor evo-blink"><i ref={haloRef} className="evo-halo" /></span>
        </span>
      </div>
    </div>
  );
}
