import { canvasTexture } from '../scene-kit.js';
import { paintArt } from './paint.js';

export function createArtCache(make = (series, tokenId) =>
  canvasTexture(128, 160, (ctx, width, height) => paintArt(ctx, width, height, series, tokenId)).texture) {
  const textures = new Map();
  return {
    get(series, tokenId) {
      const key = series + ':' + tokenId;
      if (!textures.has(key)) {
        if (textures.size === 48) {
          const oldest = textures.keys().next().value;
          textures.get(oldest).dispose();
          textures.delete(oldest);
        }
        textures.set(key, make(series, tokenId));
      }
      return textures.get(key);
    },
    // 先释放不再挂出的画，避免逐出墙上仍在使用的纹理。
    retain(works) {
      const visible = new Set(works.map(({ series, tokenId }) => series + ':' + tokenId));
      for (const [key, texture] of textures) if (!visible.has(key)) {
        texture.dispose();
        textures.delete(key);
      }
    },
    get size() { return textures.size; },
    dispose() {
      for (const texture of textures.values()) texture.dispose();
      textures.clear();
    },
  };
}
