import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds, and mirrors the static production bundle to docs/
      // (with .nojekyll + 404.html) so GitHub Pages works cleanly whether
      // configured for "GitHub Actions" or "Deploy from a branch (/docs)".
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          if (fs.existsSync(distDir)) {
            // Exclude scratch AI Studio prompt attachments from published output
            const distAistudio = path.resolve(distDir, 'assets/aistudio');
            if (fs.existsSync(distAistudio)) {
              fs.rmSync(distAistudio, {recursive: true, force: true});
            }

            // Prepare static SPA fallback and .nojekyll in dist/
            const distIndex = path.resolve(distDir, 'index.html');
            if (fs.existsSync(distIndex)) {
              fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '');
              fs.copyFileSync(distIndex, path.resolve(distDir, '404.html'));
            }

            // Sync clean static build to docs/ so branch-based GitHub Pages (/docs)
            // skips Jekyll and deploys the Vite app with zero errors
            const docsDir = path.resolve(__dirname, 'docs');
            fs.rmSync(docsDir, {recursive: true, force: true});
            fs.cpSync(distDir, docsDir, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
