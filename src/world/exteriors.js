// 城市加载时一起准备外观，室内继续由场所注册表按需导入。
export { buildClock as clock } from '../venue/clock/exterior.js';
export { buildPost as post } from '../venue/post/exterior.js';
export { buildAgents as agents } from '../venue/agents/exterior.js';
export { buildCouncil as council } from '../venue/council/exterior.js';
export { buildGallery as gallery } from '../venue/gallery/exterior.js';
export { buildLending as lending } from '../venue/lending/exterior.js';
export { buildExchange as exchange } from '../venue/exchange/exterior.js';
export { buildDock as dock } from '../venue/dock/exterior.js';
export { buildWorkshop as workshop } from '../venue/workshop/exterior.js';
export { buildLaunchpad as launchpad } from '../venue/launchpad/exterior.js';
export { buildCinema as cinema } from '../venue/cinema/exterior.js';
export { buildArcade as arcade } from '../venue/arcade/exterior.js';
export { buildGold as gold } from '../venue/gold/exterior.js';
export { buildKeys as keys } from '../venue/keys/exterior.js';
export { buildVending as vending } from '../venue/vending/exterior.js';
export { buildNewsstand as newsstand } from '../venue/newsstand/exterior.js';
export { dressExterior } from './exterior-detail.js';
