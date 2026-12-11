import versions from 'virtual:asset-versions';

/**
 * URL of a file in public/assets, with a hash of its contents attached (see vite.config.ts),
 * so caches can never hand out an old copy of a repainted picture.
 */
export function asset(file: string): string {
  const v = versions[file];
  return v ? `assets/${file}?v=${v}` : `assets/${file}`;
}
