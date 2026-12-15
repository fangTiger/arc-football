// 自由文字按 Unicode 码点裁剪，合计不超过四百字。草稿和回信均不参与城市取景。
const trim = (text, n) => typeof text === 'string' ? [...text].slice(0, n).join('') : '';
export function cleanLetter(raw) {
  const wishes = Array.isArray(raw?.wishes) ? raw.wishes.slice(0, 3).map(w => trim(w, 40)) : [];
  return {
    hello: raw?.hello === 'us' ? 'us' : 'uk', year: trim(raw?.year, 80), wishes,
    others: trim(raw?.others, 160), sign: trim(raw?.sign, 32),
    sentAt: Number.isSafeInteger(raw?.sentAt) && raw.sentAt > 0 ? raw.sentAt : 0,
  };
}

export function editLetter(s, fields) {
  if (s.letter.sentAt) return false;
  s.letter = cleanLetter({ ...s.letter, ...fields, sentAt: 0 });
  return true;
}

export function sendLetter(s, date) {
  if (s.letter.sentAt || !s.letter.wishes.some(w => w.trim())) return false;
  s.letter.sentAt = +date;
  return true;
}

export function reply(s, locale) {
  const { sign, wishes, others, sentAt, hello } = s.letter;
  const zh = locale === 'zh', names = s.stockings.map(sock => sock.name);
  if (!sentAt) return zh ? '祝住在这间屋里的每一位圣诞快乐！\n\n—— 圣诞老爹' :
    'Merry Christmas to everyone in this house.\n\n— F.C.';
  const name = sign.trim() || names[0] || (zh ? '朋友' : 'friend');
  const list = wishes.filter(w => w.trim()).map(w => '“' + w + '”').join(zh ? '、' : ', ');
  const snack = s.treats?.set;
  if (zh) return '亲爱的' + name + '：\n\n那晚风很大，你的信从烟囱里飞出来，正落在我的手套上。你写下的愿望' + list + '，我都读到了。' +
    (others.trim() ? '\n\n还有你替别人许的愿“' + others + '”。我也把它记在了心里。' : '') +
    (snack ? '\n\n谢谢你的' + (snack === 'uk' ? '百果馅饼和热茶' : '牛奶和饼干') + '。驯鹿也托我谢谢你留的胡萝卜。' : '') +
    '\n\n祝' + (names.join('、') || name) + '圣诞快乐！\n—— ' + (hello === 'uk' ? '圣诞老爹' : '圣诞老人');
  return 'Dear ' + name + ',\n\nYour letter sailed up the chimney on a windy night and landed right in my mitten. I read your wishes, ' +
    list + '.' + (others.trim() ? '\n\nI tucked your wish for someone else, “' + others + '”, safely in my pocket too.' : '') +
    (snack ? '\n\nThank you for the ' + (snack === 'uk' ? 'mince pie and hot tea' : 'milk and cookies') +
      '. The reindeer sends thanks for the carrot.' : '') +
    '\n\nMerry Christmas to ' + (names.join(', ') || name) + '!\n— ' + (hello === 'uk' ? 'F.C.' : 'Santa');
}
