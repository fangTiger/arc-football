// 站点配置：读取 public/site.json（可选的标识图片、整张拼图、自备音乐），读取失败按空配置处理
const EMPTY = { usdcLogo: '', partnerLogo: '', tifo: '', bgm: '' };
const SAFE = /^[\w./-]+\.(png|jpe?g|webp|svg|mp3|m4a|ogg)$/i; // 只接受同站相对路径，避免加载任意外部地址

export async function loadSite() {
  try {
    const r = await fetch('site.json', { cache: 'no-cache' });
    if (!r.ok) return { ...EMPTY };
    const j = await r.json(), out = { ...EMPTY };
    for (const k of Object.keys(EMPTY)) if (typeof j[k] === 'string' && SAFE.test(j[k]) && !j[k].includes('..')) out[k] = j[k];
    return out;
  } catch { return { ...EMPTY }; }
}

/** 加载一张图片，失败返回 null */
export function loadImage(src) {
  return new Promise((res) => {
    if (!src) return res(null);
    const im = new Image();
    im.onload = () => res(im.naturalWidth > 0 ? im : null);
    im.onerror = () => res(null);
    im.src = src;
  });
}
