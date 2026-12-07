import { FULL_SONG_TRANSFERS } from './transfers.js';

export const copy = {
  zh: {
    difficulty: '难度', easy: '简单', normal: '普通', hard: '困难',
    lowFlash: '低闪烁模式', start: '开始', recalibrate: '重新校准', calibration: '跟拍校准',
    tap: '听到节拍时按任意轨道键，跟满 8 拍。', skip: '跳过', loading: '正在生成谱面…',
    empty: '暂时没有收到链上转账，稍后再试', mainnetOnly: '请切换到 Arc 主网游玩。',
    audioError: '无法启动游戏音频，请重试。',
    hp: '血量', score: '分数', progress: '进度', combo: '连击',
    paused: '游戏暂停', resume: '继续', restart: '重新开始', back: '回到游戏厅',
    finish: '本局结算', best: '最高分', maxCombo: '最大连击', largest: '最大一笔',
    replay: '再来一局', retry: '重试', ready: '准备', space: '空格',
    perfect: '完美', great: '优秀', good: '良好', miss: '漏拍',
    tiers: { lt1: '不足 1 USDC', lt100: '1–100 USDC', lt1k: '100–1000 USDC', lt10k: '1000–1 万 USDC',
      lt100k: '1 万–10 万 USDC', gte100k: '10 万 USDC 以上' },
    data: n => ['本局谱面来自 Arc 主网 ', ' 的 ' + n + ' 笔真实转账'],
    transferProgress: (n, remaining) => '已收到 ' + n + ' 笔链上转账' + (n >= FULL_SONG_TRANSFERS
      ? ' · 够玩完整的一首了'
      : ' · 攒到 120 笔可以玩完整的一首' + (remaining == null ? '' : '（大约还要 ' + remaining + ' 秒）')),
    short: n => '这段时间只有 ' + n + ' 笔，少于 120 笔，已全部用上',
  },
  en: {
    difficulty: 'Difficulty', easy: 'Easy', normal: 'Normal', hard: 'Hard',
    lowFlash: 'Low-flash mode', start: 'Start', recalibrate: 'Recalibrate', calibration: 'Timing calibration',
    tap: 'Press any lane key in time with the 8 clicks.', skip: 'Skip', loading: 'Building chart…',
    empty: 'No onchain transfers yet. Try again shortly.', mainnetOnly: 'Switch to Arc mainnet to play.',
    audioError: 'Game audio could not start. Please try again.',
    hp: 'Health', score: 'Score', progress: 'Progress', combo: 'Combo',
    paused: 'Paused', resume: 'Resume', restart: 'Restart', back: 'Back to arcade',
    finish: 'Results', best: 'Best score', maxCombo: 'Max combo', largest: 'Largest transfer',
    replay: 'Play again', retry: 'Retry', ready: 'Get ready', space: 'SPACE',
    perfect: 'Perfect', great: 'Great', good: 'Good', miss: 'Miss',
    tiers: { lt1: 'Under 1 USDC', lt100: '1–100 USDC', lt1k: '100–1K USDC', lt10k: '1K–10K USDC',
      lt100k: '10K–100K USDC', gte100k: 'Over 100K USDC' },
    data: n => ['This chart comes from ' + n + ' real transfers on Arc mainnet, ', ''],
    transferProgress: (n, remaining) => n + ' on-chain transfers received' + (n >= FULL_SONG_TRANSFERS
      ? ' · Enough for a full song'
      : ' · 120 for a full song' + (remaining == null ? '' : ' (about ' + remaining + ' s to go)')),
    short: n => 'Only ' + n + ' transfers arrived in this period, fewer than 120; all were used.',
  },
};
