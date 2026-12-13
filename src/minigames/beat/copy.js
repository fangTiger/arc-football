import { FULL_SONG_TRANSFERS } from './transfers.js';

const estimatedWait = (n, seconds) => seconds ?? Math.ceil((FULL_SONG_TRANSFERS - n) / 3);

export const copy = {
  zh: {
    difficulty: '难度', easy: '简单', normal: '普通', hard: '困难', recommended: '第一次玩推荐',
    lowFlash: '低闪烁模式', start: '开始', calibrate: '校准', calibration: '跟拍校准',
    tap: '听到节拍时按任意轨道键，跟满 8 拍。', skip: '跳过', loading: '正在生成谱面…',
    empty: '暂时没有收到链上转账，稍后再试', mainnetOnly: '请切换到 Arc 主网游玩。',
    audioError: '无法启动游戏音频，请重试。',
    score: '总分', progress: '本章进度', combo: '连击',
    paused: '游戏暂停', resume: '继续', settle: '结算', restart: '重新开始', exit: '退出', back: '回到游戏厅',
    finish: '本局结算', best: '最高分', maxCombo: '最大连击', accuracy: '准确率',
    replay: '再来一局', retry: '重试', ready: '准备', space: '空格',
    perfect: '完美', great: '优秀', good: '良好', miss: '漏拍',
    instructions: '没有血条，一章接一章一直玩，按 Esc 可随时结算。',
    bluetoothTip: '戴蓝牙耳机时先点“校准”，否则声音会比画面慢。',
    chapter: n => '第 ' + n + ' 章',
    cleared: n => '已完成 ' + n + ' 章',
    partial: (n, percent) => '第 ' + n + ' 章进行到 ' + percent + '%',
    banner: (n, score, accuracy) => '第 ' + n + ' 章完成 · 本章 ' + score + ' 分 · 准确率 ' + accuracy + '%',
    data: n => ['本局谱面来自 Arc 主网 ', ' 的 ' + n + ' 笔真实转账'],
    noData: '本局尚未使用转账',
    reused: '部分转账重复使用',
    transferProgress: (n, remaining) => '已收到 ' + n + ' 笔链上转账' + (n >= FULL_SONG_TRANSFERS
      ? ' · 够了，可以开始'
      : ' · 攒到 120 笔谱面就不重复（大约还要 ' + estimatedWait(n, remaining) + ' 秒）'),
  },
  en: {
    difficulty: 'Difficulty', easy: 'Easy', normal: 'Normal', hard: 'Hard', recommended: 'Best for beginners',
    lowFlash: 'Low-flash mode', start: 'Start', calibrate: 'Calibrate', calibration: 'Timing calibration',
    tap: 'Press any lane key in time with the 8 clicks.', skip: 'Skip', loading: 'Building chart…',
    empty: 'No onchain transfers yet. Try again shortly.', mainnetOnly: 'Switch to Arc mainnet to play.',
    audioError: 'Game audio could not start. Please try again.',
    score: 'Total score', progress: 'Chapter progress', combo: 'Combo',
    paused: 'Paused', resume: 'Resume', settle: 'Finish', restart: 'Restart', exit: 'Exit', back: 'Back to arcade',
    finish: 'Results', best: 'Best score', maxCombo: 'Max combo', accuracy: 'Accuracy',
    replay: 'Play again', retry: 'Retry', ready: 'Get ready', space: 'SPACE',
    perfect: 'Perfect', great: 'Great', good: 'Good', miss: 'Miss',
    instructions: 'Play chapter after chapter without a health bar. Press Esc to finish anytime.',
    bluetoothTip: 'Using Bluetooth headphones? Select Calibrate first, or the sound may lag behind the visuals.',
    chapter: n => 'Chapter ' + n,
    cleared: n => n + (n === 1 ? ' chapter cleared' : ' chapters cleared'),
    partial: (n, percent) => 'Chapter ' + n + ' at ' + percent + '%',
    banner: (n, score, accuracy) => 'Chapter ' + n + ' clear · ' + score + ' pts · ' + accuracy + '% accuracy',
    data: n => ['This run used ' + n + ' real transfers on Arc mainnet, ', ''],
    noData: 'No transfers used yet',
    reused: 'Some transfers were used more than once',
    transferProgress: (n, remaining) => n + ' on-chain transfers received' + (n >= FULL_SONG_TRANSFERS
      ? ' · Ready to play'
      : ' · 120 for a chart without repeats (about ' + estimatedWait(n, remaining) + ' s to go)'),
  },
};
