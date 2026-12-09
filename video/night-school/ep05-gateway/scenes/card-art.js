// 第 5 集共用：霓虹储值卡（Gateway 统一余额）
export const giftCard = (w, label = 'USDC · Gateway') => `<svg width="${w}" height="${w * .62}" viewBox="0 0 500 310"><defs><linearGradient id="gc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3ad6ff"/><stop offset=".55" stop-color="#4f95f5"/><stop offset="1" stop-color="#ff4fa3"/></linearGradient></defs>
  <rect x="6" y="6" width="488" height="298" rx="30" fill="url(#gc)" stroke="#fff" stroke-width="5"/><rect x="40" y="90" width="80" height="60" rx="10" fill="#ffd23f"/><path d="M40 120h80M80 90v60" stroke="#c99a12" stroke-width="3"/>
  <text x="40" y="60" font-family="Avenir Next Condensed" font-style="italic" font-weight="700" font-size="34" fill="#fff">PREPAID · ALL BRANCHES</text>
  <text x="40" y="250" font-family="Chalkboard SE" font-weight="700" font-size="48" fill="#fff">${label}</text></svg>`
