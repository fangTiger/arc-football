import { seasonPhase } from '../../../calendar.js';

// 沿用旧存档键，内容按展示序号固定。两种语言的纸条各自写笑点，不从另一种语言直译。
export const crackers = [
  ['#9d383b','#e7ae42','Pocket top','迷你陀螺',
    'Why did the top decline a chair? It had just found its turning point.',
    '小陀螺为什么不肯坐雪橇？它说，直来直去的，多没意思。'],
  ['#235b51','#ce6250','Tape measure','小卷尺',
    'The tape measure took a day off. By tea it had stretched to a week.',
    '卷尺给长袜量脚，量到袜口就忘了。它一紧张就缩回去了。'],
  ['#435478','#8cccb7','Nine linked rings','九连环',
    'What did the ninth ring write on its card? “Still very attached to the family.”',
    '九连环排队买栗子，摊主说，一位一位来。它们说，这可难了。'],
  ['#8d414e','#e99b73','Compass','小指南针',
    'I asked my compass where the biscuits were. It pointed at the north end of my mouth.',
    '指南针为什么总爱转身？谁喊一声“南边”，它就想回头看看。'],
  ['#246075','#f6ce65','Whistle','小哨子',
    'The whistle joined our silent reading club. It lasted one breath.',
    '小哨子说自己会唱十二首歌。大家一听，原来是同一个调，吹了十二遍。'],
  ['#704361','#83b0da','Paper boat','小纸船',
    '“How deep is this sea?” asked the paper boat. “One saucer,” said the captain.',
    '纸船为什么不敢过冬？它听说河面一结冰，就得改行当帽子。'],
  ['#83552c','#e58173','Toy train','小火车',
    'Our little train arrived a year late. It left the rug at eleven fifty-nine.',
    '小火车跨年最忙，车头已经到明年了，车尾还在等今年的乘客。'],
  ['#285653','#d5c185','Kite','小风筝',
    'My kite has a very long list of plans. I have to hold the end of it.',
    '风筝把新年愿望写在尾巴上。风一吹，念出来一长串省略号。'],
  ['#764b58','#92c58a','Yo-yo','溜溜球',
    'The yo-yo sent a postcard from the floor. It got home before the post did.',
    '溜溜球跟我说了十次再见。每次我刚挥手，它又回来了。'],
  ['#39557a','#efa358','Wooden duck','木头小鸭',
    'Our wooden duck asked for a bath. We gave it a very small dusting.',
    '木头鸭为什么不跟雪人比赛游泳？它怕一回头，雪人已经游得到处都是。'],
  ['#95392f','#b6a2d6','Little drum','小鼓',
    'The drum tried to tiptoe upstairs. The first step gave it a standing ovation.',
    '小鼓想学猫走路，练了一夜。第二天楼下问，昨晚谁搬家了？'],
  ['#315d41','#ffcc56','Tin telescope','小望远镜',
    'I looked through the wrong end of my telescope. At last the tree fit back in its box.',
    '望远镜问我，明年的圣诞节有多远？我说，把它掉个头，能近一点。'],
].map(([paper, crown, toy, toyZh, en, zh], index) => {
  const day = index < 7 ? 25 + index : index - 6;
  return { key: index < 7 ? '12-' + day : '01-0' + day, mine: index % 2 === Number(index >= 7),
    index, paper, crown, toy, toyZh, en, zh };
});

export const crackerDays = date => seasonPhase(date) === 'off' ? [] : crackers;

export function pullCracker(s, date, key) {
  const day = crackerDays(date).find(item => item.key === key);
  if (!day || s.crackers[key]) return null;
  s.crackers[key] = +date;
  return day;
}
