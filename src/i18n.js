// 中英双语：默认英文；优先级 URL ?lang > 本机偏好 > 默认。纯模块，可在 Node 测试中导入（不在导入时访问 DOM）
import { bus } from './bus.js';

export const DICT = {
  en: {
    txAnatomyTitle: "Whole transaction",
    txAnatomyLoading: "Loading…",
    hudHide: 'Hide', hudShow: 'Show', hudList: 'List ◂', hudScoreboard: 'Scoreboard',
    "cityNoWebgl": "The 3D view requires WebGL2",
    "cityRequiresWebgl": "A browser with WebGL2 is required",
    "cityEntry": "← City Map", aboutBtn: "About",
    timelineTitle: 'Relationship timeline', timelineStart: 'Back to start', timelinePlay: 'Play', timelinePause: 'Pause', timelineSpeed: 'Playback speed {speed}×', timelineLatest: 'Jump to latest',
    timelineReadout: 'As of about {date} · {n} transfers · {m} counterparties', timelineFollow: 'Following timeline · As of about {date}', timelineUnfollow: 'Stop following',
    timelineDropped: 'Timeline covers only the latest 50,000 transfers', timelineBefore: 'Requested block precedes retained history; showing the oldest block',

    ledgerPair: '{from} ↔ {to}', ledgerTitle: 'Transfer details', ledgerTime: 'Time', ledgerDirection: 'Direction', ledgerFrom: 'Sender', ledgerTo: 'Receiver', ledgerAmount: 'Amount', ledgerType: 'Type', ledgerHash: 'Transaction hash',
    ledgerNative: 'Native USDC', ledgerErc20: 'ERC-20', dir_all: 'All', dir_out: 'Sent', dir_in: 'Received', dir_self: 'Self',
    ledgerExport: 'Export CSV', ledgerPrev: 'Previous', ledgerNext: 'Next', ledgerPage: 'Page {n}/{m} · {total} transfers', ledgerSort: 'Sort by {field}', ledgerParty: 'With {addr}',
    ledgerDropped: 'Only the latest 50,000 transfer details are retained; totals cover all transfers read',
    lookupFull: 'Expand view', lookupCollapse: 'Collapse view', lookupFilter: 'Only transfers with this address', cardLookup: 'Address lookup transfer', cardType: 'Type', cardDirection: 'Direction', lookupAgo: 'About {ago} ago (estimated by block)',

    rpButton: 'Match reports', rpUnavailable: 'Generated at full time', rpNotice: 'Full-time report ready · View', rpTitle: 'Full-time report', rpPreview: 'Full-time match report image', rpHistory: 'Recent matches', rpPrevious: 'Previous match', rpNext: 'Next match', rpMatchScore: 'Match {n} · {a} : {b}',
    rpDownload: 'Download PNG', rpCopy: 'Copy image', rpCopied: 'Image copied', rpCopyFail: 'Could not copy image; please download', rpShare: 'Share', rpShareFail: 'Could not share; please download', rpPost: 'Post to X', rpPostHint: 'To include the image on X, download it and attach it yourself.', rpPostText: 'Match {n} full time · Teal {a} : {b} Orange · {seen} real USDC transfers on the pitch', rpRendering: 'Preparing image…', rpRenderFail: 'Could not generate image; please reopen',
    rpFullTime: 'FULL TIME', rpPasses: 'Passes T : O', rpPossession: 'Possession T : O', rpSteals: 'Steals', rpShots: 'Shots', rpOnPitch: 'On-pitch transfers', rpVolume: 'Match volume', rpBiggest: 'Biggest kick',
    rpGoals: 'GOALS', rpNoGoals: 'No goals this match', rpStar: 'Most active', rpTouch: '{n} touch', rpTouches: '{n} touches', rpPassMap: 'Pass map · 4-3-3', rpMapLegend: 'Size: touches · Width: count · Arrows: transfer direction',
    rpDisclaimer: 'Personal experiment · Not an official Arc / Circle work · Reads public chain data only',

    lookupSource: 'Source: {source}', sourceIndex: 'Index', sourceRpc: 'Public RPC', lookupQuota: 'Shared quota remaining today: {n}%',
    index_done: 'Read the earliest transfer',
    indexFallback: 'Index quota exhausted (or unavailable), switching to public RPC scanning', timeApprox: 'About ',
    scan_first: 'Reading the first segment…', scan_bound: 'Locating first activity…', scan_scanning: 'Scanning history…', scan_paused: 'Scan paused', scan_stopped: 'Scan stopped', scan_error: 'RPC busy, scan paused',
    scan_confirm: 'Stopped at the latest {n} transfers ({date} onward). Load earlier for older records', scan_limited: 'Only the latest 50,000 transfers are counted ({date} onward)', scan_done: 'Traced back to first activity ({date})',
    scanProgress: 'History scan progress', scanNumbers: 'Scanned to {date} (block #{block}) · Read {n} transfers · Requests {requests} · Downloaded {mb} MB · About {m} minutes remaining',
    scanNumbersHeld: 'Scanned to {date} (block #{block}) · Read {n} transfers · Requests {requests} · Downloaded {mb} MB',
    scanPause: 'Pause', scanResume: 'Resume', scanStop: 'Stop', scanConfirm: 'Load earlier', scanGenesis: 'Continue to genesis block',
    lookupTitle: 'Address activity', lookupBtn: 'Look up address (/)', lookupEntry: 'Look up address', lookupAddress: 'Arc address', lookupPlaceholder: 'Enter or paste a 0x… address', lookupSearch: 'Search', lookupClear: 'Clear', lookupPrompt: 'Enter an address to scan USDC transfer history.',
    lookupTransferMap: 'Transfer network', lookupScanEmpty: 'This address has no USDC transfers',
    lookupInvalid: 'Invalid address format', lookupZero: 'The zero address represents minting and burning', lookupLoading: 'Loading recent transfers…', lookupBusy: 'RPC busy. Please retry.', lookupRetry: 'Retry', lookupEmpty: 'No USDC transfers found',
    lookupSeat: '{team} · Seat {n} · {role}', lookupRange: '{span} · Blocks {from}–{to}', lookupCountAmount: '{n} transfers · {amount} USDC', lookupSent: 'Sent', lookupReceived: 'Received', lookupCounterparties: 'Counterparties', stPassesLookup: 'Passes',
    passMap: 'Pass map', layout_graph: 'Graph', layout_pitch: 'Pitch', outside: 'Off pitch', otherN: '{n} other addresses', lookupExpand: 'Expand recent', lookupCenter: 'Center here', lookupEdgeTransfers: 'Transfers between these addresses',
    legendPass: 'Solid: pass', legendSteal: 'Dashed: steal', legendEncoding: 'Arrows: direction · Size / width: log amount · ⚽: center',
    legendRelation_center: 'Center', legendRelation_payee: 'Payee', legendRelation_payer: 'Payer', legendRelation_both: 'Two-way', legendRelation_other: 'Other',
    legendRelationEncoding: 'Color = direction · Width = amount',
    role_gk: 'GK', role_df: 'DEF', role_mf: 'MID', role_fw: 'FWD', lookupRecords: 'On-pitch activity this session', lookupNoRecords: 'No on-pitch activity recorded this session', lookupRecent: 'Recent transfers (up to 20)', lookupNoTransfers: 'No transfers to display', lookupDisclaimer: 'Relationships reflect USDC transfers only, not identity associations',
    title: 'Night City · built on Arc · Live USDC transfers as a 3D night city (personal experiment)',
    desc: 'Live USDC transfers on Arc, played out as a 3D night city with a football stadium at its heart. Built on Arc; a personal experiment that only reads public data, not an official Arc or Circle work.',
    brandHtml: 'Night City <span>Night Match</span>',
    sub: 'Every play is a real USDC transfer on Arc',
    chipMain: 'ARC MAINNET · REAL USDC', chipTest: 'ARC TESTNET · TEST USDC',
    netMain: 'Arc Mainnet', netTest: 'Arc Testnet', switchTo: 'Switch to {net}',
    team0: 'Teal', team1: 'Orange',
    connecting: 'Connecting…', live: 'Live · Block {n}', lost: 'Connection lost, retrying',
    feedBtn: 'Plays', helpBtn: 'How it works', tvTitle: 'TV mode (T)', langBtn: 'ZH', langTitle: 'Switch to Chinese',
    soundOn: 'Sound on', soundOff: 'Sound off', musicOn: 'Music on', musicOff: 'Music off',
    feedEyebrow: 'On the pitch', feedHint: 'Tap for details',
    helpTitle: 'How to watch',
    help1: 'Each player stands for a group of Arc addresses: an address ending in an <b>odd digit plays for Teal</b>, <b>even for Orange</b>.',
    help2: 'A transfer between same-team addresses = <b>pass</b>; to the other team = <b>steal</b>.',
    help3: 'An amount above the largest of the last 40 on-pitch transfers = <b>shot</b>; a tx hash ending in 0–4 scores.',
    help4: 'Mint on chain = throw-in; burn = ball goes out.',
    help5: 'Every 3 s only the 3 largest transfers take the pitch; <b>every other one lights up a seat in the stands</b> — click a light for details too.',
    helpData: 'Data: public chain data via public RPC and Alchemy read-only queries proxied by this site backend. No wallet, no signing, no transactions. Press T for TV mode, Esc closes the card.',
    cellVol: '10-min volume', cellCnt: '10-min transfers', cellBt: 'Block time', cellLights: 'Crowd lights', unitSec: 's',
    disc: 'Personal experiment · Not an official Arc / Circle work<br>Reads public chain data only, no wallet, no betting',
    discPartner: 'Logos belong to their owners · Not affiliated with Arc, Circle or any club',
    partnerFallback: 'Live USDC on Arc',
    inspo: 'Inspired by the Circle × Chelsea FC partnership: USDC on the shirt from 2026/27 ↗',
    inspoHelp: 'Inspiration: since the 2026/27 season Circle (the USDC issuer) has been Chelsea FC’s principal partner, with USDC on the front of the shirt. This page is an independent fan-made experiment and is not part of that partnership.',
    soundHint: '🔊 Tap anywhere to turn on sound',
    nextTrack: 'Next track',
    musicHelp: 'Music: classic terrace anthems — Glory Glory (Battle Hymn of the Republic), the Triumphal March from Aida and When the Saints Go Marching In — in public-domain recordings by U.S. military bands (via Wikimedia Commons). Click the track name to skip.',
    stMatch: 'Match', stPasses: 'Passes T : O', stSteals: 'Steals', stShots: 'Shots', stVolume: 'Match volume', stBiggest: 'Biggest kick',
    matchN: 'Match {n}', ft: 'FT', poss: 'Possession Teal {a}% : Orange {b}%', block: 'block',
    k_pass: 'Pass', k_steal: 'Steal', k_shot: 'Shot', k_throw: 'Throw-in', k_out: 'Out', k_crowd: 'Stands',
    kGoal: 'Shot · GOAL', kSaved: 'Shot · Saved', kThrow: 'Throw-in · Mint', kOut: 'Out · Burn', kQueued: 'Up next',
    goal: 'GOAL!', saved: 'SAVED!', hashEnds: 'hash ends in {h}', fulltime: 'Full time', ftLine: 'Match {n} · Teal {a} : {b} Orange', kickoff: 'Kick-off!',
    ledIdle: 'Live USDC transfers on Arc · personal experiment', ledGoal: 'GOAL! {team}  {score}',
    cardPitch: 'On-pitch transfer', cardCrowd: 'Crowd light · not played', cardPlay: 'Play', cardBlock: 'Block', cardFee: 'Network fee', cardTx: 'Tx',
    zeroMint: 'Zero address (mint)', zeroBurn: 'Zero address (burn)', copy: 'Copy', copied: 'Copied', copyFail: 'Copy failed', close: 'Close',
    loading: 'Loading…', feeVal: '{fee} USDC (gas paid in native USDC)', na: 'Unavailable', why: 'Why: ',
    readAgo: 'Read {ago} ago', behind: ' · {n} blocks behind head', agoS: '{s}s', agoM: '{m}m {s}s',
    tail: 'ending {c}',
    rThrow: 'Sent from the zero address = mint → throw-in; receiver {t} plays for {tt}',
    rOut: 'Sent to the zero address = burn → ball out; sender {f} plays for {tf}',
    rPass: 'Sender {f} and receiver {t} both play for {tf} → pass',
    rSteal: 'Sender {f} plays for {tf}, receiver {t} for {tt} → steal',
    rShot: 'Amount beats the largest of the last {n} on-pitch transfers ({max} USDC) → shot; hash ends in {h}, {res}',
    rGoal: 'within 0–4 → goal', rSaved: 'not within 0–4 → saved',
    rCrowd: 'Not one of the 6 largest this round, so it lit up a seat in the stands instead ({f} plays for {tf})',
    none: 'nobody', mint: 'mint',
  },
  zh: {
    txAnatomyTitle: "整笔交易",
    txAnatomyLoading: "读取中…",
    hudHide: '收起', hudShow: '展开', hudList: '列表 ◂', hudScoreboard: '记分牌',
    "cityNoWebgl": "3D 画面需要 WebGL2",
    "cityRequiresWebgl": "需要支持 WebGL2 的浏览器",
    "cityEntry": "← 城市地图", aboutBtn: "关于",
    timelineTitle: '关系时间轴', timelineStart: '回到开头', timelinePlay: '播放', timelinePause: '暂停', timelineSpeed: '播放速度 {speed}×', timelineLatest: '跳到最新',
    timelineReadout: '截至 约 {date} · {n} 笔 · {m} 个对手方', timelineFollow: '跟随时间轴 · 截至约 {date}', timelineUnfollow: '取消跟随',
    timelineDropped: '时间轴仅覆盖最近 5 万笔', timelineBefore: '指定区块早于已读最旧区块，已定位到最旧位置',

    ledgerPair: '{from} ↔ {to}', ledgerTitle: '转账明细', ledgerTime: '时间', ledgerDirection: '方向', ledgerFrom: '发送方', ledgerTo: '接收方', ledgerAmount: '金额', ledgerType: '类型', ledgerHash: '交易哈希',
    ledgerNative: '原生 USDC', ledgerErc20: 'ERC-20', dir_all: '全部', dir_out: '转出', dir_in: '转入', dir_self: '自转',
    ledgerExport: '导出 CSV', ledgerPrev: '上一页', ledgerNext: '下一页', ledgerPage: '第 {n}/{m} 页 · {total} 笔', ledgerSort: '按{field}排序', ledgerParty: '与 {addr} 往来',
    ledgerDropped: '仅保留最近 5 万笔明细，汇总覆盖全部已读转账',
    lookupFull: '展开视图', lookupCollapse: '收起视图', lookupFilter: '只看与它的转账', cardLookup: '查地址转账', cardType: '类型', cardDirection: '方向', lookupAgo: '约 {ago}（按区块估算）',

    rpButton: '战报', rpUnavailable: '终场后生成', rpNotice: '终场战报已生成 · 查看', rpTitle: '终场战报', rpPreview: '终场战报图片', rpHistory: '最近场次', rpPrevious: '上一场', rpNext: '下一场', rpMatchScore: '第 {n} 场 · {a} : {b}',
    rpDownload: '下载 PNG', rpCopy: '复制图片', rpCopied: '图片已复制', rpCopyFail: '复制失败，请下载图片', rpShare: '系统分享', rpShareFail: '分享失败，请下载图片', rpPost: '发到 X', rpPostHint: '发到 X 时，请下载图片后自行附上。', rpPostText: '第 {n} 场终场 · 青队 {a} : {b} 橙队 · 本场 {seen} 笔真实 USDC 转账上场', rpRendering: '正在生成图片…', rpRenderFail: '图片生成失败，请重新打开',
    rpFullTime: '终场', rpPasses: '传球 青 : 橙', rpPossession: '控球率 青 : 橙', rpSteals: '抢断', rpShots: '射门', rpOnPitch: '上场转账', rpVolume: '本场流转', rpBiggest: '最大一脚',
    rpGoals: '进球', rpNoGoals: '本场暂无进球', rpStar: '本场最活跃', rpTouch: '{n} 次触球', rpTouches: '{n} 次触球', rpPassMap: '传球网络图 · 4-3-3', rpMapLegend: '点大小：触球 · 线粗细：次数 · 箭头：转账方向',
    rpDisclaimer: '个人实验，非 Arc / Circle 官方作品，只读公开链上数据',

    lookupSource: '数据源：{source}', sourceIndex: '索引', sourceRpc: '公共 RPC', lookupQuota: '今日共享额度剩余 {n}%',
    index_done: '已读到最早的一笔转账',
    indexFallback: '索引额度已用完（或不可用），改用公共 RPC 扫描', timeApprox: '约',
    scan_first: '正在读取第 1 段…', scan_bound: '正在定位首次活动…', scan_scanning: '正在扫描历史…', scan_paused: '扫描已暂停', scan_stopped: '扫描已停止', scan_error: 'RPC 繁忙，已暂停',
    scan_confirm: '已停在最近 {n} 笔（{date} 起），需要更早的记录请点“加载更早”', scan_limited: '只统计最近 5 万笔（{date} 起）', scan_done: '已追溯到首次活动（{date}）',
    scanProgress: '历史扫描进度', scanNumbers: '已扫描到 {date}（区块 #{block}）· 已读 {n} 笔 · 请求 {requests} · 已下载 {mb} MB · 剩余约 {m} 分钟',
    scanNumbersHeld: '已扫描到 {date}（区块 #{block}）· 已读 {n} 笔 · 请求 {requests} · 已下载 {mb} MB',
    scanPause: '暂停', scanResume: '继续', scanStop: '停止', scanConfirm: '加载更早', scanGenesis: '继续扫到创世区块',
    lookupTitle: '地址往来', lookupBtn: '查地址（快捷键 /）', lookupEntry: '查地址', lookupAddress: 'Arc 地址', lookupPlaceholder: '输入或粘贴 0x… 地址', lookupSearch: '查询', lookupClear: '清空', lookupPrompt: '输入地址，逐步查看 USDC 转账历史。',
    lookupTransferMap: '转账关系图', lookupScanEmpty: '该地址没有 USDC 转账记录',
    lookupInvalid: '地址格式不正确', lookupZero: '零地址代表铸造和销毁', lookupLoading: '加载近期转账中…', lookupBusy: 'RPC 繁忙，请稍后重试', lookupRetry: '重试', lookupEmpty: '没有找到 USDC 转账',
    lookupSeat: '{team} · {n} 号位 · {role}', lookupRange: '{span} · 区块 {from}–{to}', lookupCountAmount: '{n} 笔 · {amount} USDC', lookupSent: '转出', lookupReceived: '转入', lookupCounterparties: '对手方', stPassesLookup: '传球',
    passMap: '传球网络图', layout_graph: '图谱', layout_pitch: '球场', outside: '场外', otherN: '其他 {n} 个地址', lookupExpand: '展开近期', lookupCenter: '以它为中心', lookupEdgeTransfers: '两地址之间的转账',
    legendPass: '实线：传球', legendSteal: '虚线：抢断', legendEncoding: '箭头：方向 · 大小/粗细：金额对数 · ⚽：中心',
    legendRelation_center: '中心', legendRelation_payee: '收款方', legendRelation_payer: '付款方', legendRelation_both: '双向', legendRelation_other: '其他',
    legendRelationEncoding: '颜色 = 方向 · 粗细 = 金额',
    role_gk: '门将', role_df: '后卫', role_mf: '中场', role_fw: '前锋', lookupRecords: '本页上场记录', lookupNoRecords: '本页尚无上场记录', lookupRecent: '最近转账（最多 20 条）', lookupNoTransfers: '暂无转账', lookupDisclaimer: '关系只反映 USDC 转账，不代表身份关联',
    title: '不夜城 · built on Arc · 链上实时转账 3D 夜城（个人实验）',
    desc: '把 Arc 链上实时发生的 USDC 转账演成一座 3D 夜城，城中心是一座足球场。built on Arc；个人实验，只读公开数据，非 Arc / Circle 官方作品。',
    brandHtml: '不夜城 <span>夜场</span>',
    sub: '每一笔都是 Arc 上的真实 USDC 转账',
    chipMain: 'ARC 主网 · 真实 USDC', chipTest: 'ARC 测试网 · 测试 USDC',
    netMain: 'Arc 主网', netTest: 'Arc 测试网', switchTo: '切换到 {net}',
    team0: '青队', team1: '橙队',
    connecting: '连接中…', live: '实时 · 区块 {n}', lost: '连接失败，重试中',
    feedBtn: '动作', helpBtn: '怎么看', tvTitle: 'TV 模式（快捷键 T）', langBtn: 'EN', langTitle: '切换至英文',
    soundOn: '声音：开', soundOff: '声音：关', musicOn: '音乐：开', musicOff: '音乐：关',
    feedEyebrow: '场上动作', feedHint: '点开看详情',
    helpTitle: '怎么看这场球',
    help1: '每个球员代表一组 Arc 地址：地址末位是<b>奇数进青队</b>，<b>偶数进橙队</b>。',
    help2: '同队地址之间转账 = <b>传球</b>；转给对方队 = <b>抢断</b>。',
    help3: '金额打破最近 40 笔上场转账的最高值 = <b>射门</b>；交易哈希末位 0–4 进球。',
    help4: '链上铸造 = 界外球入场；销毁 = 球出界。',
    help5: '每 3 秒只挑金额最大的 3 笔上场；<b>其余每一笔都化作看台上的一道闪光</b>，点闪光也能看详情。',
    helpData: '数据：只读公开链上数据（公共 RPC + 经本站后端代理的 Alchemy 只读查询），不连钱包、不签名、不发交易。按 T 进入 TV 模式，Esc 关闭卡片。',
    cellVol: '最近 10 分钟流转', cellCnt: '最近 10 分钟转账', cellBt: '实测出块', cellLights: '看台闪光', unitSec: '秒',
    disc: '个人实验 · 非 Arc / Circle 官方作品<br>只读公开链上数据，不连钱包，不涉及竞猜',
    discPartner: '标识归各自所有者 · 与 Arc、Circle 及任何俱乐部均无关联',
    partnerFallback: 'Arc 链上实时 USDC',
    inspo: '灵感来自 Circle × Chelsea FC 合作：2026/27 赛季起 USDC 登上球衣胸前 ↗',
    inspoHelp: '灵感来源：2026/27 赛季起，USDC 发行方 Circle 成为 Chelsea FC 的主要合作伙伴，USDC 印在球衣胸前。本页是独立的个人实验，不属于这项合作。',
    soundHint: '🔊 点击任意位置开启声音',
    nextTrack: '下一首',
    musicHelp: '音乐：三首球场经典——Glory Glory（共和国战歌）、《阿依达》凯旋进行曲、When the Saints Go Marching In，均为美国军乐队演奏的公有领域录音（来自 Wikimedia Commons）。点曲名可切下一首。',
    stMatch: '场次', stPasses: '传球 青 : 橙', stSteals: '抢断', stShots: '射门', stVolume: '本场流转', stBiggest: '最大一脚',
    matchN: '第 {n} 场', ft: '终场', poss: '控球率 青 {a}% : 橙 {b}%', block: '区块',
    k_pass: '传球', k_steal: '抢断', k_shot: '射门', k_throw: '界外球', k_out: '出界', k_crowd: '看台',
    kGoal: '射门 · 进球', kSaved: '射门 · 扑出', kThrow: '界外球 · 铸造', kOut: '出界 · 销毁', kQueued: '待上场',
    goal: '进球！', saved: '扑出！', hashEnds: '哈希末位 {h}', fulltime: '终场', ftLine: '第 {n} 场 · 青队 {a} : {b} 橙队', kickoff: '开球！',
    ledIdle: 'Arc 链上实时 USDC 转账 · 个人实验', ledGoal: '进球！{team}  {score}',
    cardPitch: '上场转账', cardCrowd: '看台闪光 · 未上场', cardPlay: '动作', cardBlock: '区块', cardFee: '网络手续费', cardTx: '交易',
    zeroMint: '零地址（铸造）', zeroBurn: '零地址（销毁）', copy: '复制', copied: '已复制', copyFail: '复制失败', close: '关闭',
    loading: '读取中…', feeVal: '{fee} USDC（原生 USDC 支付 gas）', na: '暂不可用', why: '为什么：',
    readAgo: '约 {ago}被读到', behind: ' · 比最新区块早 {n} 个区块', agoS: '{s} 秒前', agoM: '{m} 分 {s} 秒前',
    tail: '末位 {c}',
    rThrow: '从零地址转出 = 链上铸造 → 界外球，{t} 属{tt}',
    rOut: '转到零地址 = 链上销毁 → 球出界，{f} 属{tf}',
    rPass: '发送方{f}、接收方{t}都属{tf} → 传球',
    rSteal: '发送方{f}属{tf}，接收方{t}属{tt} → 抢断',
    rShot: '金额打破最近 {n} 笔上场转账的最高值（{max} USDC）→ 射门；哈希末位 {h} {res}',
    rGoal: '在 0–4 内 → 进球', rSaved: '不在 0–4 内 → 扑出',
    rCrowd: '这笔转账不是本轮金额最大的 6 笔之一，没有上场，化作看台上的一道闪光（{f}属{tf}）',
    none: '无', mint: '铸造',
  },
};

// 场景分块在首次渲染前注册自己的文案，沿用当前语言。
export function registerTranslations(messages) {
  for (const key of ['en', 'zh']) Object.assign(DICT[key], messages[key]);
}

const ok = (l) => l === 'en' || l === 'zh';
function initial() {
  try { const q = new URLSearchParams(globalThis.location?.search ?? '').get('lang'); if (ok(q)) return q; } catch { /* 无 location（Node 测试） */ }
  try { const s = globalThis.localStorage?.getItem('arc-lang'); if (ok(s)) return s; } catch { /* 隐私模式可能抛错 */ }
  return 'en';
}
let cur = initial();

export const lang = () => cur;
/** 翻译：{x} 占位用 vars.x 替换；缺键时回退英文再回退键名 */
export function t(key, vars) {
  let s = DICT[cur][key] ?? DICT.en[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  return s;
}
export function setLang(l) {
  if (!ok(l) || l === cur) return;
  cur = l;
  try { globalThis.localStorage?.setItem('arc-lang', l); } catch { /* 忽略 */ }
  if (globalThis.document) {
    const url = new URL(location.href);
    url.searchParams.set('lang', l);
    history.replaceState(history.state, '', url);
    applyStatic();
  }
  bus.emit('lang', l);
}
/** 重写带 data-i18n* 属性的静态节点（字典里的固定文本，不含任何链上数据） */
export function applyStatic(root = document) {
  document.documentElement.lang = cur === 'zh' ? 'zh-CN' : 'en';
  document.title = t('title');
  document.querySelector('meta[name=description]')?.setAttribute('content', t('desc'));
  root.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach((e) => { e.innerHTML = t(e.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-title]').forEach((e) => { e.title = t(e.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-aria]').forEach((e) => { e.setAttribute('aria-label', t(e.dataset.i18nAria)); });
}
