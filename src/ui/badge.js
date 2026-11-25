// 品牌区 "USDC × 合作方" 标识位：图片路径来自 site.json（项目本身不附带任何第三方商标文件）
// 未配置时只显示内置的通用硬币 + "Live USDC on Arc"
import { loadImage } from '../site.js';

const $ = (id) => document.getElementById(id);
export const COIN_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#1b4fd6"/><circle cx="12" cy="12" r="7.6" fill="none" stroke="#fff" stroke-width="1.3" opacity=".85"/><text x="12" y="16.2" text-anchor="middle" font-size="11" font-weight="800" fill="#fff" font-family="-apple-system,sans-serif">$</text></svg>';

export function createBadge(site) {
  const st = { usdc: 'builtin', partner: null };
  const mark = $('usdcMark');
  mark.innerHTML = COIN_SVG + '<b>USDC</b>'; // 内置固定 SVG，不含外部数据
  loadImage(site.usdcLogo).then((im) => {
    if (!im) return;
    im.alt = 'USDC'; im.className = 'logo'; mark.replaceChildren(im); st.usdc = site.usdcLogo;
  });
  loadImage(site.partnerLogo).then((im) => {
    if (!im) return;
    const img = $('partnerImg'); img.src = im.src; img.alt = 'Partner'; img.hidden = false;
    $('pX').hidden = false; $('pFallback').hidden = true; $('discPartner').hidden = false; st.partner = site.partnerLogo;
  });
  return { state: () => ({ ...st }) };
}
