import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * The opening screen must show before the app's own files arrive, so its logo and CSS are
 * written into index.html. The main stylesheet goes after it: the browser paints the splash
 * while that file is still downloading.
 */
function splashScreen() {
  const read = (file) => readFileSync(new URL(`./src/brand/${file}`, import.meta.url), 'utf8');
  return {
    name: 'tripzy-splash',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const css = read('tripzy-logo.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
        const sheets = [];
        return html
          .replace(/[ \t]*<link rel="stylesheet"[^>]*href="\/assets\/[^>]*>\n?/g, (tag) => {
            sheets.push(tag.trim());
            return '';
          })
          .replace('<!-- tripzy:styles -->', () => sheets.join('\n    '))
          .replace('<!-- tripzy:logo -->', () => read('tripzy-animated.svg').trim())
          .replace('</head>', () => `<style>${css}</style>\n  </head>`);
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), splashScreen()],
    build: {
      // Avatars and trip covers are served as separate, cacheable files instead of inlined base64.
      assetsInlineLimit: (file) => (/[/](avatars|covers)[/]/.test(file) ? false : undefined),
    },
    server: {
      port: Number(env.VITE_DEV_PORT || 5173),
      strictPort: true,
      // Same-origin API in development: the HttpOnly refresh cookie just works.
      proxy: {
        '/api': { target: env.VITE_API_PROXY_TARGET || 'http://localhost:8000', changeOrigin: false, ws: true },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.js'],
      include: ['src/**/*.test.{js,jsx}'],
      css: false,
      restoreMocks: true,
    },
  };
});
