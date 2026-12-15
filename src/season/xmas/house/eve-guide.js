// 三格图示沿用装树说明卡；栗子多一格，单独讲出锅时机。
const pencil = 'M8 39l3-10L33 7l8 8-22 22ZM11 29l8 8M28 12l8 8';
const hand = 'M15 34V14a4 4 0 0 1 8 0v10l12 3v9l-5 6H18L8 31q-1-7 7-2';
const fold = 'M5 8h38v31H5ZM5 8l19 17L43 8';
const star = 'M24 3v42M6 14l36 20M6 34l36-20M17 8l7 7 7-7M17 40l7-7 7 7';
const ball = 'M20 10V5h8v5M24 10a16 16 0 1 0 .1 0M16 23q2-5 6-6';
const sock = 'M13 6h19v23q11-1 11 7t-14 5L13 36ZM13 14h19M13 26q9 0 9 12';
const fire = 'M25 4q1 11-9 18l-4-7Q0 41 24 42T36 14l-3 8ZM18 40l7-13 5 13';
const pan = 'M4 23h28q-3 16-14 16T4 23ZM32 23l12-8M11 18q-4-5 1-10M21 18q-4-5 1-10';
const book = 'M4 8q13-3 20 4 7-7 20-4v30q-12-3-20 4-8-7-20-4ZM24 12v30';
const gift = 'M6 20h36v21H6ZM4 13h40v7H4ZM24 13v28M24 13C9 13 9 1 16 5ZM24 13C39 13 39 1 32 5Z';
const bell = 'M8 35Q14 31 14 20a10 10 0 0 1 20 0q0 11 6 15ZM20 39q4 6 8 0M5 23q0-9 5-14m33 14q0-9-5-14';
const wind = 'M36 10a18 18 0 1 0 5 19M36 3v12H24M19 30v-9l12-3v10M19 30a4 3 0 1 1-1-2M31 28a4 3 0 1 1-1-2';
const games = {
  craft: [4, ['Cut a snowflake','剪纸雪花'], [fold,pencil,star], [['Fold three times','对折三次'],['Cut 3–16 shapes','剪掉三到十六块'],['Unfold and hang','展开并挂好']]],
  bauble: [4, ['Year bauble','年份球'], [ball,pencil,hand], [['Pick a colour','挑个颜色'],['Write a keepsake','写一句话'],['Tap to add dots','点上花纹']]],
  stockings: [2, ['Family stockings','我家的长袜'], [sock,pencil,hand], [['Choose a fabric','挑选面料'],['Stitch a name','绣上名字'],['Drag to a hook','拖到挂钩']]],
  letter: [3, ['Write a letter','写信'], [pencil,fold,fire], [['Write a wish','写下愿望'],['Fold the letter','折好信纸'],['Hold over the fire','按住放进火里']]],
  treats: [2, ['Leave a treat','给他留点心'], [pan,hand,star], [['Pick a tradition','选择一套'],['Set out a snack','放好点心'],['A carrot, too','还有胡萝卜']]],
  bank: [2, ['Bank the fire','让炉火小下去'], [hand,fire,pan], [['Take the poker','拿起拨火棍'],['Drag over the logs','拖动拨散木柴'],['Leave the embers','留下炭火']]],
  chestnuts: [2, ['Roast chestnuts','烤栗子'], ['M10 10l28 28M38 10 10 38',fire,pan,ball],
    [['Score an X','逐颗划十字'],['Slide onto the fire','拖锅上火'],['Toss at the hiss','听到嘶嘶就颠锅'],['Lift off when golden','金黄时拖离火焰']]],
  story: [5, ['Bedtime story','读《圣诞前夜》'], [book,hand,star], [['Take the book','拿起故事书'],['Turn the pages','翻动书页'],['Read by the fire','炉边读诗']]],
  unpack: [2, ['Open stockings','拆长袜'], [sock,hand,ball], [['Find a name','找到名字'],['Tap a stocking','点鼓起的长袜'],['Try each toy','点一点小玩意']]],
  reply: [2, ['Read the reply','看看他来过没有'], [fire,fold,book], [['Follow the tracks','沿着脚印'],['Find the seal','找到火漆印'],['Read the note','打开回信']]],
  gifts: [1,['Open presents','拆礼物'],[gift,hand,fold],[['Choose a parcel','挑个礼盒'],['Drag to tear the paper','拖撕包装纸'],['Lift the lid','揭开盒盖']]],
  hunt: [1,['Find the pickle','找玻璃酸黄瓜'],[hand,bell,ball],[['Search the branches','在枝叶间移动'],['Listen for a bright chime','听铃声变清脆'],['Tap the pickle','点中酸黄瓜']]],
  globe: [2,['Shake the snow globe','摇雪景球'],[ball,hand,star],[['Hold the globe','握住雪景球'],['Shake side to side','左右摇晃'],['Watch the snow settle','看雪慢慢落下']]],
  musicBox: [2,['Wind the music box','八音盒'],[book,wind,bell],[['Choose a cylinder','选音筒'],['Circle the handle','绕把手画圈'],['Let the tune slow down','松手听余音']]],
  crackers: [5,['Today’s cracker','今天的拉炮'],['M44 18H22V30H44ZM22 24L14 15V33ZM12 24H2l6-6M2 24l6 6'],[['Hold the left end and pull all the way left','按住拉炮左端，向左拉到底']]],
  cards: [3,['Christmas cards','贺卡绳'],[gift,fold,book],[['Visit a place in town','逛逛城里的场所'],['Pick a card','选一张贺卡'],['Turn it over','翻到背面']]],
  takedown: [1,['Take down the tree','撤下圣诞树'],[ball,wind,gift],[['Tap each ornament','逐件点下饰品'],['Drag the lights down','向下拖回灯串'],['Pack the topper last','最后摘下顶饰']]],
  family: [1,['Our family','我们家的'],[gift,star,ball],[['Open last year’s box','打开去年的盒子'],['Pick a keepsake','挑一件纪念品'],['Hang it again','再挂上树']]],
  replay: [0,['Have your Christmas Eve now','补过一个平安夜'],[sock,book,star],[['Set out stockings and treats','挂长袜、留点心'],['Read a story','读个故事'],['Sleep until morning','睡醒就到清晨']]],
};
export const eveStations = { burn: 2, sent: 2, ...Object.fromEntries(Object.entries(games).map(([id, [station]]) => [id, station])) };
export function extendLessons(titles, steps, drawings) {
  for (const [id, [, title, icons, words]] of Object.entries(games)) {
    titles[id] = title;
    steps[id] = words;
    drawings[id] = icons;
  }
  titles.bed = ['Go to bed','去睡觉'];
  titles.burn = titles.sent = titles.letter;
  return Object.keys(games);
}
