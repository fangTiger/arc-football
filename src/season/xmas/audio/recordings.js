// 本地录音均经响度对齐并转为 64 kbps 的 AAC，时长以秒计。
const commons = 'https://commons.wikimedia.org/wiki/File:';
const publicDomain = 'Public domain';
const airForce = 'U.S. Air Force Band';
const rockies = 'U.S. Air Force Band of the Rockies';
const rockiesZh = '美国空军落基山军乐团';

function recording(file, title, performer, duration, source, [titleZh, performerZh]) {
  return {
    src: 'audio/xmas/' + file + '.m4a',
    title, titleZh, performer, performerZh, license: publicDomain, sourcePage: commons + source, duration,
  };
}

const carols = [
  recording('jingle-bells', 'Jingle Bells', 'U.S. Air Force Band of Mid-America (Starlifter & Roots in Blue)', 132.8,
    'Jingle_Bells_(2020)_-_Starlifter_and_Roots_in_Blue_-_United_States_Air_Force_Band_of_Mid-America.mp3',
    ['铃儿响叮当', '美国空军中部军乐团（星空运输机与蓝色根源乐队）']),
  recording('deck-the-halls', 'Deck the Halls', airForce + ' & Singing Sergeants', 151.3,
    'Deck_the_Halls_(USAFB_Concert_Band).ogg', ['装饰大厅', '美国空军军乐团与军士合唱团']),
  recording('carol-of-the-bells', 'Carol of the Bells', rockies, 165.4,
    'Carol_of_the_Bells_-_Concert_Band_-_United_States_Air_Force_Band_of_the_Rockies.mp3', ['钟声颂歌', rockiesZh]),
];

export const newYearRecording = recording('auld-lang-syne', 'Auld Lang Syne', 'U.S. Navy Band Ceremonial Band', 64.3,
  'Auld_Lang_Syne_-_U.S._Navy_Band.ogg', ['友谊地久天长', '美国海军军乐团礼仪乐队']);

export const isNewYearPhase = phase => phase === 'new-year' || phase === 'new-years-day';

export function recordingPlaylistForPhase(phase, random = Math.random) {
  if (isNewYearPhase(phase)) return [newYearRecording, ...carols];
  const start = Math.floor(random() * carols.length);
  return [...carols.slice(start), ...carols.slice(0, start)];
}
