// 全局配置：网络、比赛节奏、视觉常量（只读公开数据，不涉及钱包和私钥）
export const NETS = {
  mainnet: { key: 'mainnet', name: 'Arc 主网', rpc: 'https://rpc.mainnet.arc.io', tx: 'https://explorer.arc.io/tx/', addr: 'https://explorer.arc.io/address/' },
  testnet: { key: 'testnet', name: 'Arc 测试网', rpc: 'https://rpc.testnet.arc.io', tx: 'https://testnet.arcscan.app/tx/', addr: 'https://testnet.arcscan.app/address/' },
};
export function pickNet(search) {
  return new URLSearchParams(search).get('net') === 'testnet' ? NETS.testnet : NETS.mainnet;
}

// 比赛读取六位 ERC-20 日志；地址扫描读取含原生转账的十八位系统日志。
export const USDC = '0x3600000000000000000000000000000000000000';
export const USDC_NATIVE_LOG = '0x' + 'f'.repeat(39) + 'e';
export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
export const ZERO = '0x0000000000000000000000000000000000000000';

// 数据量（用户要求：要小）
export const POLL_MS = 3000;       // 每 3 秒轮询一次
export const MAX_BLOCKS = 30;      // 最多看最近 30 个区块
export const PICK = 3;             // 每次只挑最大的 3 笔上场
export const QUEUE_MAX = 12;       // 等待上场的队列上限
export const RPC_TIMEOUT_MS = 8000;
export const STATS_WINDOW_MS = 10 * 60 * 1000; // 底部统计：最近 10 分钟

// 地址查询：按需读取，限制请求频率、缓存和图谱规模
export const HISTORY_BLOCKS = 10000;
export const HISTORY_GAP_MS = 300;
export const HISTORY_BACKOFF_MS = 2000;
export const HISTORY_CACHE_TTL_MS = 60000;
export const HISTORY_CACHE_MAX = 20;
export const GRAPH_NODES_MAX = 80;
export const GRAPH_EXPAND_MAX = 10;

// 渐进扫描：串行限速、确认门槛与内存缓存。
export const SCAN_GAP_MS = 150;
export const SCAN_GAP_MAX_MS = 1000;
export const SCAN_BACKOFF_MAX_MS = 30000;
export const SCAN_FAIL_MAX = 5;
export const SCAN_CONFIRM_MB = 50;
export const SCAN_CONFIRM_MIN = 10;
export const SCAN_KEEP = 5;
export const SCAN_SAMPLES = 20;
export const SCAN_REDRAW_MS = 1500;
export const LEDGER_MAX = 50000;
export const LEDGER_PAGE = 50;

// 比赛规则
export const HIST = 40, HIST_MIN = 12; // 射门 = 打破最近 40 笔上场转账的最高金额（至少攒满 12 笔）
export const MATCH_SECONDS = 300;      // 真实 5 分钟 = 比赛 90 分钟
export const FULLTIME_PAUSE = 6;       // 终场后 6 秒开下一场
export const CELEBRATE_SECONDS = 3;

// 视觉
export const TEAM = [
  { name: '青队', color: '#2fb7a8', keeper: '#8c6cff', accent: '#e9fbf8', keeperAccent: '#eee9ff', keeperGlove: '#e8ecf2' },
  { name: '橙队', color: '#f08a24', keeper: '#d9d14a', accent: '#1d2230', keeperAccent: '#282d32', keeperGlove: '#e8ecf2' },
];
export const CROWD_LIGHTS_MAX = 400;
export const CROWD_LIGHT_LIFE = 30; // 秒
