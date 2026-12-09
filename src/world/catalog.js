// 3D 地图与 2D 列表共用场所位置和开放状态。
export const LAYOUT = [
  { id: 'stadium', district: 'center', pos: [0, 0], status: 'live' },
  { id: 'fx', district: 'finance', pos: [-860, -400], status: 'live', clear: 60 },
  { id: 'mint', district: 'finance', pos: [-1070, -230], status: 'live', clear: 72 },
  { id: 'vault', district: 'finance', pos: [-690, -250], status: 'live', clear: 50 },
  { id: 'gold', district: 'finance', pos: [-1150, -470], status: 'live', clear: 40 },
  { id: 'exchange', district: 'finance', pos: [-971, -343], status: 'live', clear: 53 },
  { id: 'lending', district: 'finance', pos: [-785, -540], status: 'live', clear: 46 },
  { id: 'workshop', district: 'harbor', pos: [1010, -962], status: 'live', clear: 39 },
  { id: 'dock', district: 'harbor', pos: [825, -868], status: 'live', clear: 0 },
  { id: 'lighthouse', district: 'harbor', pos: [1360, -1170], status: 'live', clear: 0 },
  { id: 'launchpad', district: 'market', pos: [1060, -80], status: 'live', clear: 40 },
  { id: 'bazaar', district: 'market', pos: [900, 60], status: 'live', clear: 72 },
  { id: 'vending', district: 'market', pos: [1040, 210], status: 'live', clear: 50 },
  { id: 'keys', district: 'market', pos: [790, 230], status: 'live', clear: 40 },
  { id: 'gallery', district: 'market', pos: [1240, 70], status: 'live', clear: 37 },
  { id: 'arcade', district: 'market', pos: [1170, -270], status: 'live', clear: 32 },
  { id: 'clock', district: 'civic', pos: [-150, 700], status: 'live', clear: 80 },
  { id: 'post', district: 'civic', pos: [-440, 830], status: 'live', clear: 45 },
  { id: 'apartments', district: 'civic', pos: [260, 880], status: 'live', clear: 40 },
  { id: 'council', district: 'civic', pos: [-20, 950], status: 'live', clear: 49 },
  { id: 'agents', district: 'civic', pos: [-625, 1070], status: 'live', clear: 38 },
  { id: 'cinema', district: 'civic', pos: [365, 740], status: 'live', clear: 38 },
  { id: 'newsstand', district: 'civic', pos: [-150, 790], status: 'live', clear: 17 },
];
export const DISTRICTS = {
  finance: { name: ['金融区', 'FINANCE'], color: '#e8b04a', label: [-1080, -60] },
  harbor: { name: ['港口区', 'HARBOR'], color: '#3fa9f5', label: [700, -820] },
  market: { name: ['市集区', 'MARKET'], color: '#e0559b', label: [1080, 380] },
  civic: { name: ['市政区', 'CIVIC'], color: '#7fd6a0', label: [-330, 1000] },
};

// 跨海大桥由路网生成，落点取桥面中段。
export const BRIDGE = { id: 'bridge', district: 'harbor', status: 'live', pos: [-240, -1512], y: 33 };
