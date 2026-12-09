import React, { useEffect, useRef } from 'react';

interface Floating3DParticlesProps {
  color?: string;
  count?: number;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  radius: number;
  driftSpeed: number;
  angleOffset: number;
}

export function Floating3DParticles({
  color = '#ffffff',
  count = 180,
  className = '',
}: Floating3DParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const colorRef = useRef(color);
  // Update immediately during render so the next animation frame uses the new theme color with zero lag
  colorRef.current = color;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId = 0;
    let width = canvas.parentElement?.clientWidth || window.innerWidth;
    let height = canvas.parentElement?.clientHeight || window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const applySize = () => {
      width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.parentElement?.clientHeight || window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    applySize();

    const spread = Math.max(width, height) * 0.8;
    const focalLength = 450;

    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: (Math.random() - 0.5) * spread * 2,
      y: (Math.random() - 0.5) * spread * 2,
      z: (Math.random() - 0.5) * spread * 2,
      radius: Math.random() * 2.2 + 0.8,
      driftSpeed: Math.random() * 0.35 + 0.15,
      angleOffset: Math.random() * Math.PI * 2,
    }));

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const handleResize = () => {
      if (!canvas) return;
      applySize();
    };

    window.addEventListener('resize', handleResize);

    let rotationY = 0;
    let pausedForThemeTransition = false;

    const drawFrame = (advanceMotion = true) => {
      ctx.clearRect(0, 0, width, height);
      const cosY = Math.cos(rotationY);
      const sinY = Math.sin(rotationY);
      ctx.fillStyle = colorRef.current;
      const halfW = width / 2;
      const halfH = height / 2;

      for (const p of particles) {
        if (advanceMotion && !prefersReducedMotion) {
          p.y -= p.driftSpeed;
          p.x += Math.sin(p.y * 0.01 + p.angleOffset) * 0.15;
          if (p.y < -spread) p.y = spread;
        }

        const rx = p.x * cosY - p.z * sinY;
        const rz = p.z * cosY + p.x * sinY;

        const depth = rz + spread + 200;
        if (depth <= 10) continue;

        const scale = focalLength / depth;
        const screenX = halfW + rx * scale;
        const screenY = halfH + p.y * scale;
        const size = Math.max(0.4, p.radius * scale);

        if (
          screenX < -size ||
          screenX > width + size ||
          screenY < -size ||
          screenY > height + size
        ) {
          continue;
        }

        const alpha = Math.min(0.85, Math.max(0.08, scale * 0.65));

        ctx.beginPath();
        ctx.arc(screenX, screenY, size, 0, Math.PI * 2);
        ctx.globalAlpha = alpha;
        ctx.fill();
      }

      ctx.globalAlpha = 1;
    };

    const render = () => {
      if (pausedForThemeTransition) {
        animationFrameId = 0;
        return;
      }
      if (!prefersReducedMotion) {
        rotationY += 0.0018;
      }
      drawFrame(true);
      if (!prefersReducedMotion) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    const handleThemeTransition = (event: Event) => {
      const detail = (event as CustomEvent<{ phase: 'prepare' | 'start' | 'end'; isDark: boolean }>).detail;
      if (!detail) return;
      if (detail.phase === 'prepare') {
        pausedForThemeTransition = true;
        if (animationFrameId) {
          cancelAnimationFrame(animationFrameId);
          animationFrameId = 0;
        }
      } else if (detail.phase === 'start') {
        // Synchronously paint one crisp frame in the target theme color for the new View Transition snapshot
        colorRef.current = detail.isDark ? '#FFFFFF' : '#09090b';
        drawFrame(false);
      } else if (detail.phase === 'end') {
        pausedForThemeTransition = false;
        if (!prefersReducedMotion && !animationFrameId) {
          animationFrameId = requestAnimationFrame(render);
        }
      }
    };

    window.addEventListener('evotest:theme-transition', handleThemeTransition);

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('evotest:theme-transition', handleThemeTransition);
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
    };
  }, [count]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
