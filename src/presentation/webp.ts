// Bandwidth (2026-12-07): images with a WebP copy (tools/art/to-webp.mjs) load the copy — about a third of
// the size. Applied once to Phaser's loader, so every `load.image` / `load.spritesheet` call keeps its
// .png/.jpg path; an image without a copy (new art not converted yet) loads as before.
import Phaser from 'phaser';
import list from '../config/webp-assets.json';

/** Image path → its original's hash (the hash is for tests/webp.test.ts). */
const HAVE = new Set<string>(Object.keys(list as Record<string, string>));

/** The URL to fetch: the WebP copy when there is one. */
export function webpUrl(url: string): string {
  const clean = url.replace(/^\.?\//, '');
  return HAVE.has(clean) ? url.replace(/\.(png|jpe?g)$/i, '.webp') : url;
}

let done = false;

export function useWebp() {
  if (done) return;
  done = true;
  // `load.image` etc. are copied onto each loader, but every file goes through the shared addFile
  const proto = Phaser.Loader.LoaderPlugin.prototype as unknown as { addFile: (f: unknown) => unknown };
  const orig = proto.addFile;
  proto.addFile = function (this: unknown, file: unknown) {
    for (const f of Array.isArray(file) ? file : [file]) {
      const x = f as { type?: string; url?: unknown };
      if ((x.type === 'image' || x.type === 'spritesheet') && typeof x.url === 'string') x.url = webpUrl(x.url);
    }
    return orig.call(this, file);
  };
}
