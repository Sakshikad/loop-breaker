import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

/** Writes dist/sw.js with every built file listed, versioned by their content. */
function serviceWorker(): Plugin {
  let outDir = '';
  let root = '';
  return {
    name: 'loop-breaker-service-worker',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      // Every browser that supports service workers loads the woff2 fonts.
      const files = listFiles(outDir)
        .filter((file) => !file.endsWith('sw.js') && !file.endsWith('.woff'))
        .sort();
      const template = readFileSync(join(root, 'pwa/sw.js'), 'utf8');
      const hash = createHash('sha256').update(template);
      const urls = files.map((file) => `./${relative(outDir, file).replaceAll('\\', '/')}`);
      files.forEach((file, i) => hash.update(urls[i]).update(readFileSync(file)));
      writeFileSync(
        join(outDir, 'sw.js'),
        template
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('__FILES__', JSON.stringify(urls, null, 2)),
      );
    },
  };
}

export default defineConfig({
  // Relative paths, so the build also works from a subfolder.
  base: '/loop-breaker/',
  plugins: [react(), serviceWorker()],
});
