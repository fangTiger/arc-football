// 贴图读取：图片在后台线程解码，上传显卡时主线程不再停下来等。
import { Texture } from 'three';

/** 与 TextureLoader.loadAsync 用法相同，只是翻转方向要在读取时说明，读完再改 flipY 不起作用。 */
export const bitmaps = {
  /** @param {string} url @param {boolean} [flip] 是否上下翻转；按行取样或画进画布的图片传 false */
  async loadAsync(url, flip = true) {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error('贴图读取失败：' + url);
    const image = await createImageBitmap(await reply.blob(), { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const texture = new Texture(image);
    texture.flipY = flip;
    texture.needsUpdate = true;
    // 传进显卡后就不再需要内存里的像素，4096 见方的一张要占 64 MB
    texture.onUpdate = () => { texture.onUpdate = null; image.close(); };
    return texture;
  },
};

const STRIP = 128;

/**
 * 画面进行中补传大图。带 sRGB 颜色的 4096 见方图一次传要 110 毫秒，会掉好几帧；切成 128 行一条，每帧取一次迭代器就不会卡。
 * 总耗时不变，进场前没有画面可掉，直接用 initTexture。
 */
export function* uploadStrips(renderer, texture) {
  const { image, generateMipmaps, onUpdate } = texture, { width, height } = image;
  const source = new Texture(image);
  // 先只占显存。原图要留到最后一条传完
  texture.onUpdate = null;
  texture.source.dataReady = false;
  try {
    renderer.initTexture(texture);
    for (let y = 0; y < height; y += STRIP) {
      const end = Math.min(height, y + STRIP);
      texture.generateMipmaps = generateMipmaps && end === height; // 多级缩小图等传完再生成
      // 传普通对象即可，用 Box2 会把它带进首包
      renderer.copyTextureToTexture(source, texture, { min: { x: 0, y }, max: { x: width, y: end } }, { x: 0, y });
      yield;
    }
  } finally { onUpdate?.(texture); }
}
