import React, { useEffect, useLayoutEffect, useRef } from "react";

type ElRef = { current: HTMLElement | null };

type Props = {
  /** The "EvoTest" logo text in the navbar. The typed word flies to it when present. */
  brandRef?: ElRef;
  /** The existing "Get Started" button. The glowing cursor morphs into it when present. */
  buttonRef?: ElRef;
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
`;

/**
 * Plays the startup typing intro on every page load (both logged-in and logged-out),
 * without reading or writing any intro-seen storage flags or touching auth data.
 */
export function shouldPlayIntro(): boolean {
  return true;
}

export default function IntroSequence({ brandRef, buttonRef, onReveal, onDone, word = "EvoTest" }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLSpanElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const haloRef = useRef<HTMLElement>(null);

  // Hide the real logo + button before first paint so they never flash.
  useLayoutEffect(() => {
    const brand = brandRef?.current ?? null;
    const btn = buttonRef?.current ?? null;
    if (brand) brand.style.opacity = "0";
    if (btn) { btn.style.visibility = "hidden"; btn.style.color = "transparent"; }
  }, []);

  useEffect(() => {
    const root = rootRef.current!, line = lineRef.current!, wordEl = wordRef.current!;
    const cursor = cursorRef.current!, halo = haloRef.current!;
    const brand = brandRef?.current ?? null;
    const btn = buttonRef?.current ?? null;
    const timers: number[] = [];
    const anims: Animation[] = [];
    const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(fn, ms)); };

    const restore = () => {
      if (brand) { brand.style.opacity = ""; brand.style.transition = ""; }
      if (btn) { btn.style.visibility = ""; btn.style.color = ""; btn.style.transition = ""; }
      document.body.style.overflow = "";
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      restore(); onReveal?.(); onDone?.();
      return;
    }

    document.body.style.overflow = "hidden";

    // Match the site's own look: logo font + color, button color + radius (or active dark/light theme fallback).
    const isDark = document.documentElement.classList.contains("dark");
    const brandCS = brand ? getComputedStyle(brand) : null;
    line.style.fontFamily = brandCS ? brandCS.fontFamily : '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    line.style.color = brandCS ? brandCS.color : (isDark ? "rgb(250, 250, 250)" : "rgb(9, 9, 11)");

    const btnCS = btn ? getComputedStyle(btn) : null;
    let bg = btnCS ? btnCS.backgroundColor : (isDark ? "rgb(255, 255, 255)" : "rgb(9, 9, 11)");
    if (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent") {
      bg = isDark ? "rgb(255, 255, 255)" : "rgb(9, 9, 11)";
    }
    const [r, g, b] = (bg.match(/[\d.]+/g) || ["255", "255", "255"]).map(Number);
    const glow = `0 0 6px 1px rgba(${r},${g},${b},.95), 0 0 18px 4px rgba(${r},${g},${b},.55), 0 0 42px 10px rgba(${r},${g},${b},.35)`;
    const off = `0 0 0 0 rgba(${r},${g},${b},0), 0 0 0 0 rgba(${r},${g},${b},0), 0 0 0 0 rgba(${r},${g},${b},0)`;
    cursor.style.background = bg;
    cursor.style.boxShadow = glow;
    halo.style.background = `radial-gradient(closest-side, rgba(${r},${g},${b},.30), rgba(${r},${g},${b},.10) 45%, transparent 72%)`;
    wordEl.style.textShadow = `0 0 30px rgba(${r},${g},${b},.18)`;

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
      // Logged-in dashboard mode (no landing Get Started button): smoothly dissolve into the dashboard
      if (!brand || !btn || !btnCS) {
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

      // Logged-out landing page mode: morph cursor into Get Started button and glide word to navbar logo
      const cr = cursor.getBoundingClientRect();
      const fs = getComputedStyle(line).fontSize;
      cursor.classList.remove("evo-blink");
      cursor.getAnimations().forEach(a => a.cancel());

      // Free the cursor from the word so it can travel on its own.
      Object.assign(cursor.style, {
        position: "fixed", left: cr.left + "px", top: cr.top + "px",
        width: cr.width + "px", height: cr.height + "px", margin: "0", fontSize: fs,
      });

      const bt = btn.getBoundingClientRect();   // button is hidden but still laid out
      const radius = btnCS.borderRadius;
      const opts: KeyframeAnimationOptions = { duration: MORPH_MS, easing: EASE, fill: "forwards" };

      // 1) cursor grows into the button's exact rectangle; glow dies as it lands
      anims.push(cursor.animate([
        { left: cr.left + "px", top: cr.top + "px", width: cr.width + "px", height: cr.height + "px", borderRadius: "1px", boxShadow: glow },
        { left: bt.left + "px", top: bt.top + "px", width: bt.width + "px", height: bt.height + "px", borderRadius: radius, boxShadow: off },
      ], opts));
      anims.push(halo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MORPH_MS * 0.7, easing: "ease-out", fill: "forwards" }));

      // 2) typed word glides to the logo spot in the navbar
      const w = wordEl.getBoundingClientRect(), t = brand.getBoundingClientRect();
      const s = t.width / w.width;
      const dx = t.left + t.width / 2 - (w.left + w.width / 2);
      const dy = t.top + t.height / 2 - (w.top + w.height / 2);
      anims.push(wordEl.animate([
        { transform: "none" },
        { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
      ], opts));

      // 3) rest of the page rises in while this travels
      later(() => onReveal?.(), 300);

      // 4) landing: swap in the real logo + button with no visible seam
      later(() => {
        brand.style.transition = "opacity .35s ease";
        brand.style.opacity = "1";
        anims.push(wordEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: "forwards" }));
        btn.style.visibility = "visible";
        cursor.style.display = "none";
        btn.style.transition = "color .45s ease";  // label + arrow fade in
        btn.style.color = "";
        later(() => { restore(); root.style.display = "none"; onDone?.(); }, 600);
      }, MORPH_MS);
    };

    later(type, 600);

    return () => {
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
