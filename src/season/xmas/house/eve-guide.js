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
