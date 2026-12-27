// 本地录音均经响度对齐并转为 64 kbps 的 AAC，时长以秒计。
const commons = 'https://commons.wikimedia.org/wiki/File:';
const publicDomain = 'Public domain';
const airForce = 'U.S. Air Force Band';
const rockies = 'U.S. Air Force Band of the Rockies';
const army = "U.S. Army Band \"Pershing's Own\"";
const macLeod = 'Kevin MacLeod (incompetech.com)';
const rockiesZh = '美国空军落基山军乐团';
const armyZh = '美国陆军「潘兴亲卫」军乐团';
const macLeodZh = '凯文·麦克劳德（incompetech.com）';

function recording(file, title, performer, duration, source, [titleZh, performerZh], license = publicDomain) {
  return {
    src: 'audio/xmas/' + file + '.m4a',
    title, titleZh, performer, performerZh, license, sourcePage: commons + source, duration,
  };
}

const carols = [
  recording('jingle-bells', 'Jingle Bells', 'U.S. Air Force Band of Mid-America (Starlifter & Roots in Blue)', 132.8,
    'Jingle_Bells_(2020)_-_Starlifter_and_Roots_in_Blue_-_United_States_Air_Force_Band_of_Mid-America.mp3',
    ['铃儿响叮当', '美国空军中部军乐团（星空运输机与蓝色根源乐队）']),
  recording('deck-the-halls', 'Deck the Halls', airForce + ' & Singing Sergeants', 151.3,
    'Deck_the_Halls_(USAFB_Concert_Band).ogg', ['装饰大厅', '美国空军军乐团与军士合唱团']),
  recording('we-wish-you-a-merry-christmas', 'We Wish You a Merry Christmas', macLeod, 138,
    'We_Wish_you_a_Merry_Christmas_(ISRC_USUAN1100369).mp3', ['祝你圣诞快乐', macLeodZh], 'CC BY 3.0'),
  recording('o-christmas-tree', 'O Christmas Tree', 'U.S. Air Force Heartland of America Band (Raptor)', 169.8,
    'Oh_Christmas_Tree_-_Raptor_-_United_States_Air_Force_Heartland_of_America_Band.mp3',
    ['哦，圣诞树', '美国空军中部腹地军乐团（猛禽乐队）']),
  recording('up-on-a-housetop', 'Up on a Housetop', macLeod, 67.8,
    'Up_on_a_Housetop_(ISRC_USUAN1100365).mp3', ['在屋顶上', macLeodZh], 'CC BY 3.0'),
  recording('celebration-of-carols', 'Celebration of Carols', rockies, 234,
    'Celebration_of_Carols_-_Concert_Band_-_United_States_Air_Force_Band_of_the_Rockies.mp3', ['颂歌庆典', rockiesZh]),
  recording('carol-of-the-bells', 'Carol of the Bells', rockies, 165.4,
    'Carol_of_the_Bells_-_Concert_Band_-_United_States_Air_Force_Band_of_the_Rockies.mp3', ['钟声颂歌', rockiesZh]),
  recording('a-christmas-overture', 'A Christmas Overture', 'U.S. Air Force Reserve Band', 353.9,
    'A_Christmas_Overture_-_Concert_Band_-_United_States_Air_Force_Reserve_Band.mp3', ['圣诞序曲', '美国空军预备役军乐团']),
  recording('here-we-come-a-wassailing', 'Here We Come A-wassailing', army, 58.7,
    'U.S._Army_Band_-_Here_We_Come_A-wassailing.ogg', ['我们来报佳音', armyZh]),
  recording('good-king-wenceslas', 'Good King Wenceslas', army, 76.5,
    'U.S._Army_Band_-_Good_King_Wenceslaus.ogg', ['好国王温塞斯拉斯', armyZh]),
  recording('pat-a-pan', 'Pat-a-pan', airForce, 43,
    'Pat-a-pan_-_Concert_Band_-_United_States_Air_Force_Band.mp3', ['小鼓咚咚响', '美国空军军乐团']),
];

export const newYearRecording = recording('auld-lang-syne', 'Auld Lang Syne', 'U.S. Navy Band Ceremonial Band', 64.3,
  'Auld_Lang_Syne_-_U.S._Navy_Band.ogg', ['友谊地久天长', '美国海军军乐团礼仪乐队']);

export const isNewYearPhase = phase => phase === 'new-year' || phase === 'new-years-day';

export function recordingPlaylistForPhase(phase, random = Math.random) {
  if (isNewYearPhase(phase)) return [newYearRecording, ...carols];
  const start = Math.floor(random() * carols.length);
  return [...carols.slice(start), ...carols.slice(0, start)];
}
