const zh = {
  name: '守桥人', bridge: '跨链桥 · 夜间防线',
  controls: '← → / A D / 鼠标 移动 · 自动射击 · Esc 暂停',
  start: '守住！', continue: '继续', pause: '暂停', paused: '行动暂停', mute: '静音', unmute: '取消静音',
  retry: '再来一局', back: '返回游戏厅', over: '防线失守', newBest: '新纪录',
  score: '本局分数', best: '本机最高分', gap: n => '离最高分还差 ' + n,
  distance: '距离', weapon: '武器', squad: '队伍人数', kills: '击杀',
  trafficCalm: '桥上车流：平稳', trafficBusy: '桥上车流：繁忙',
  objective: '守住跨链桥', rest: '怪少了，快拿补给！',
  boss: '锁链守卫出现！', whale: '鲸鱼 Boss 登场！', warning: '鲸鱼来袭', whaleName: '鲸鱼', bossName: '锁链守卫', clear: 'Boss 击破 · 补给到手！',
  upgrade: '武器升级！', combo: n => n + ' 连杀', noWebGL: '当前浏览器无法启动 3D 画面。',
  weapons: ['手枪', '双枪', '霰弹', '激光', '追踪弹'],
  gates: { coins: '小币兵', rate: '射速', damage: '伤害', pierce: '穿透', spread: '散射' },
};

const en = {
  name: 'Bridge Hold', bridge: 'Cross-chain bridge · Night watch',
  controls: '← → / A D / Drag to move · Auto fire · Esc to pause',
  start: 'Hold the bridge!', continue: 'Resume', pause: 'Pause', paused: 'Hold position', mute: 'Mute', unmute: 'Unmute',
  retry: 'Play again', back: 'Back to arcade', over: 'Defense breached', newBest: 'New record',
  score: 'Run score', best: 'Local best', gap: n => n + ' to beat your best',
  distance: 'Distance', weapon: 'Weapon', squad: 'Squad strength', kills: 'Kills',
  trafficCalm: 'Bridge traffic: Light', trafficBusy: 'Bridge traffic: Busy',
  objective: 'Hold the cross-chain bridge', rest: 'Fewer enemies. Grab supplies!',
  boss: 'Chain Guardian approaches!', whale: 'Whale boss arrives!', warning: 'Whale inbound', whaleName: 'Whale', bossName: 'Chain Guardian', clear: 'Boss down · Supplies secured!',
  upgrade: 'Weapon upgraded!', combo: n => n + ' kill streak', noWebGL: 'This browser could not start the 3D view.',
  weapons: ['Pistol', 'Dual pistols', 'Shotgun', 'Laser', 'Homing'],
  gates: { coins: 'Soldiers', rate: 'Fire rate', damage: 'Damage', pierce: 'Pierce', spread: 'Spread' },
};

export const BRIDGE_COPY = { zh, en };

export function gateNumber(kind, value) {
  if (kind === 'rate') return '×' + Number(value.toFixed(2));
  return (value < 0 ? '−' : '+') + Math.abs(value);
}
