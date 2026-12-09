# Floating 3D Particles Landing & Auth Gate

## Files Included
- `src/components/Floating3DParticles.tsx` — Standalone pseudo-3D HTML5 Canvas particle background with continuous Y-axis rotation and buoyant upward drift.
- `src/components/OnboardingGate.tsx` — First-visit landing hero screen that transitions into a Google / GitHub / Guest login card over the live particle canvas.
- `src/App.tsx` — Entry wrapper using `localStorage` so first-time visitors see the landing + login flow and returning users go straight to your main app.

## Setup in Google AI Studio
1. Copy `Floating3DParticles.tsx` and `OnboardingGate.tsx` into your project's `src/components/` folder (or `components/` if your project doesn't use a `src/` root).
2. Wrap your existing main app component inside the `session` check shown in `App.tsx`.
3. Ensure `lucide-react` is installed (`npm install lucide-react` if running locally; it is pre-installed in Google AI Studio).
