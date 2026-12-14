import { isMiniGameEmbed } from '../../minigames/embed.js';

const yarrowFee = '0.05 USDC';

export const beatCabinet = {
  id: 'chain-beat', group: 'game', inline: () => import('../../minigames/beat/index.js'), author: 'Captain@mycndota',
  name: { zh: '链上节拍', en: 'Chain Beat' },
  kind: { zh: '节奏游戏', en: 'Rhythm game' },
  pitch: { zh: '每个音符都是 Arc 上的一笔真实转账，大额是长音，鲸鱼来了全场闪光。',
    en: 'Every note is a real USDC transfer on Arc — big ones are long notes, and whales light up the whole city.' },
  wallet: { zh: '不需要钱包', en: 'No wallet needed' },
  subtitle: { zh: '每个音符都是一笔真实转账。', en: 'Every note is a real transfer.' },
  controls: { zh: 'D F 空格 J K，或方向键加空格', en: 'D F Space J K, or arrow keys + Space' },
  screen: 'beat',
};

export const ARCADE = [
  { id: 'mars-roadster', group: 'game', url: 'https://mars-roadster.vercel.app', author: 'Captain@mycndota',
    name: { zh: 'Mars Roadster', en: 'Mars Roadster' },
    kind: { zh: '3D 赛车', en: '3D racing' },
    pitch: { zh: '推进器超跑：三条赛道计时赛、多人道具赛，从沙漠公路冲上太空。',
             en: 'A thruster racer: time trials on three circuits, multiplayer item races, from desert road to orbit.' },
    wallet: { zh: '钱包可选（仅用于铸造首圈纪念 NFT）', en: 'Wallet optional (only to mint a first-lap NFT)' },
    subtitle: { zh: '驾驶推进器超跑。', en: 'Race with thrusters.' },
    screen: 'roadster' },
  { id: 'niuma', group: 'game', embed: 'games/niuma/index.html', author: 'Captain@mycndota',
    name: { zh: '合成大牛马', en: 'Workhorse Merge' },
    kind: { zh: '合成闯关', en: 'Merge brawler' },
    pitch: { zh: '撞同级同事合成升职，从实习生一路干到退休。',
             en: 'Bump into same-rank coworkers to get promoted — from Intern all the way to Retired.' },
    wallet: { zh: '不需要钱包', en: 'No wallet needed' },
    subtitle: { zh: '撞同级同事，合成升职。', en: 'Merge coworkers to get promoted.' },
    screen: 'niuma' },
  { id: 'bridge-hold', group: 'game', inline: () => import('../../minigames/bridge-hold/index.js'), author: 'Captain@mycndota',
    name: { zh: '守桥人', en: 'Bridge Hold' },
    kind: { zh: '无尽射击', en: 'Endless shooter' },
    pitch: { zh: '跟 U 老师守住跨链桥，穿过加成门，带着小币兵迎击怪潮。',
             en: 'Hold the cross-chain bridge with Teacher U. Pick gates, rally coin soldiers and face the incoming waves.' },
    wallet: { zh: '不需要钱包', en: 'No wallet needed' },
    subtitle: { zh: '招兵 · 升级 · 守住桥头', en: 'Recruit. Upgrade. Hold the bridge.' },
    controls: { zh: 'A / D、← / → 或横向拖动，自动射击', en: 'A / D, ← / → or drag sideways. Firing is automatic.' },
    screen: 'bridge-hold' },
  { id: 'orbit-blades', group: 'game', inline: () => import('../../minigames/orbit-blades/index.js'), author: 'Captain@mycndota',
    name: { zh: '飞刀夜巷', en: 'Orbit Blades' },
    kind: { zh: '刀阵生存', en: 'Blade survival' },
    pitch: { zh: '在霓虹街区捡刀、闪避、追击。鲸鱼转账落下全场刀雨。',
      en: 'Pick up blades, dodge rivals and hunt through the neon district. Whale transfers bring down blade rain.' },
    wallet: { zh: '不需要钱包', en: 'No wallet needed' },
    subtitle: { zh: '捡刀扩阵，在夜巷中生存。', en: 'Build your orbit and survive the night.' },
    controls: { zh: '鼠标、触屏或方向键移动，空格、右键或双击冲刺',
      en: 'Mouse, touch or arrows to move. Space, right click or double tap to dash.' },
    screen: 'orbit-blades' },
  beatCabinet,
  { id: 'sorter', group: 'game', inline: () => import('../../minigames/sorter/index.js'), author: 'Captain@mycndota',
    name: { zh: '极速邮差', en: 'Mail Rush' },
    kind: { zh: '长龙对撞', en: 'Tail clash' },
    pitch: { zh: '8 个邮差抢真实刷卡信件，捡一封，车尾就长一格。横在对手前面引他撞龙翻车，再抢满地的信。3 分钟看谁往邮筒里存的分多。',
      en: 'Eight couriers race for real card-payment mail. Each letter grows your tail. Cut across a rival’s path, send them tumbling and scoop up the spill. Bank the most points in three minutes.' },
    wallet: { zh: '不需要钱包', en: 'No wallet needed' },
    subtitle: { zh: '引人撞龙，抢信存分', en: 'Cut them off. Bank the mail.' },
    controls: { zh: 'WASD / 方向键 / 鼠标指向开车，按住空格或左键加速，按住 Shift 或右键漂移，Esc 暂停',
      en: 'Steer with WASD, arrows or mouse. Hold Space or left-click to boost, Shift or right-click to drift. Esc pauses.' },
    screen: 'sorter' },
  { id: 'yarrow', group: 'fortune', url: 'https://yarrow-six.vercel.app/', author: 'Captain@mycndota',
    name: { zh: 'Yarrow（三易）', en: 'Yarrow' },
    kind: { zh: '易经占卜', en: 'I Ching reading' },
    pitch: { zh: '易经起卦与八字排盘，Arc 让每一次起卦都可验证。',
             en: 'I Ching and BaZi readings — Arc makes every casting verifiable.' },
    fee: yarrowFee,
    wallet: { zh: '每次 ' + yarrowFee + '（Arc 主网）', en: yarrowFee + ' per reading (Arc mainnet)' },
    subtitle: { zh: '分蓍草，起一卦。', en: 'Cast a hexagram with yarrow.' },
    screen: 'yarrow' },
];

const isHttps = url => typeof url === 'string' && /^https:\/\//i.test(url) && URL.canParse(url);

export function playableCabinets(entries = ARCADE) {
  return entries.filter(({ inline, embed, url }) => typeof inline === 'function'
    || (embed === undefined ? isHttps(url) : isMiniGameEmbed(embed)));
}

/** 地图“此刻”和记分牌用：可玩的街机数与占卜亭数 */
export function arcadeCounts(entries = ARCADE) {
  const playable = playableCabinets(entries);
  return {
    n: playable.filter(entry => entry.group !== 'fortune').length,
    booths: playable.filter(entry => entry.group === 'fortune').length,
  };
}
