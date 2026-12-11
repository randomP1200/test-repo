import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Gives every file in public/assets a short hash of its contents, read by src/assets.ts, which
// asks for pictures as `assets/square.jpg?v=<hash>`. A repainted file therefore always gets a
// new URL. Without this, a browser or the GitHub Pages CDN can keep serving its old copy of a
// repainted background under new props cut from the new painting: old and new mashed together.
function assetVersions(): Plugin {
  const id = 'virtual:asset-versions';
  const dir = fileURLToPath(new URL('./public/assets/', import.meta.url));
  return {
    name: 'asset-versions',
    resolveId: (source) => (source === id ? '\0' + id : null),
    load(moduleId) {
      if (moduleId !== '\0' + id) return null;
      const versions: Record<string, string> = {};
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const path = dir + entry.name;
        this.addWatchFile(path);
        versions[entry.name] = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 10);
      }
      return `export default ${JSON.stringify(versions)};`;
    },
  };
}

// Relative paths so the build works on GitHub Pages and inside an Android app (Capacitor).
export default defineConfig({
  base: './',
  plugins: [assetVersions()],
  build: { chunkSizeWarningLimit: 2000 },
});
