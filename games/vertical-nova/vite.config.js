import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { menuCatalog } from './tools/menu-catalog.mjs';

// Only sample routes when requested. Keep this off Vite's request thread
// so a newly unlocked catalog cannot block the next race or the Garage.
function devCatalog() {
  const worker = new Worker(
    resolve(import.meta.dirname, 'tools/menu-catalog-worker.mjs'),
  );
  return new Promise((resolve, reject) => {
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (code) reject(new Error(`Menu worker exited with code ${code}`));
    });
  });
}
export default defineConfig({
  resolve: { dedupe: ['three'] },
  worker: { format: 'es' },
  cacheDir: process.env.VN_VITE_CACHE_DIR || 'node_modules/.vite',
  // Canonical assets in the linked package are also served during development.
  server: {
    watch: {
      ignored: ['**/.desktop/**', '**/release/**', '**/.experiments/**'],
    },
    fs: {
      allow: [
        import.meta.dirname,
        resolve(import.meta.dirname, '../../worldkit'),
      ],
    },
  },
  plugins: [
    {
      name: 'vertical-nova-menu-catalog',
      resolveId(id) {
        if (id === 'virtual:menu-catalog') return '\0virtual:menu-catalog';
      },
      async load(id) {
        if (id === '\0virtual:menu-catalog')
          return `export default ${JSON.stringify(await (this.meta.watchMode ? devCatalog() : menuCatalog()))}`;
      },
      handleHotUpdate({ file, server }) {
        if (/\/assets\/audio\/sfx\/.*\.wav$/.test(file)) {
          server.ws.send({ type: 'full-reload' });
          return [];
        }
        if (
          /\/src\/(levels|renderer|ships|track|physics|core)\/|\/public\/assets\//.test(
            file,
          )
        ) {
          if (
            /\/src\/(levels|track|physics|core)\/|\/public\/assets\/menu\/[^/]+\.(webp|json)$/.test(
              file,
            )
          ) {
            const module = server.moduleGraph.getModuleById(
              '\0virtual:menu-catalog',
            );
            if (module) server.moduleGraph.invalidateModule(module);
          }
          server.ws.send({ type: 'full-reload' });
        }
      },
    },
  ],
});
