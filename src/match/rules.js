// 比赛规则（纯函数，不依赖 three 和 DOM）：地址 → 队伍/站位，转账 → 动作
import { ZERO, HIST, HIST_MIN } from '../config.js';
import { t } from '../i18n.js';

/** 地址所属队：末位奇数 0（青队），偶数 1（橙队）；零地址返回 null */
export function teamOfAddr(addr) {
  const a = addr.toLowerCase();
  if (a === ZERO) return null;
  return parseInt(a.slice(-1), 16) % 2 ? 0 : 1;
}

/** 地址 → { team, idx }：末位分队，倒数第 2~7 位对 11 取模决定 4-3-3 中的位置（0 号为门将） */
export function seat(addr) {
  const a = addr.toLowerCase();
  return { team: teamOfAddr(a), idx: parseInt(a.slice(-7, -1), 16) % 11 };
}

/** 4-3-3 号位对应的位置键（gk/df/mf/fw，界面文字由 i18n 翻译）；非法号位返回 null */
export function roleOf(idx) {
  if (!Number.isInteger(idx) || idx < 0 || idx > 10) return null;
  return idx === 0 ? 'gk' : idx <= 4 ? 'df' : idx <= 7 ? 'mf' : 'fw';
}

/** 位置缩写附带球场号位，门将使用 GK */
export function roleShort(idx) {
  const role = roleOf(idx);
  return role == null ? null : idx === 0 ? 'GK' : (idx <= 4 ? 'DF' : idx <= 7 ? 'MF' : 'FW') + idx;
}

/** 射门门槛：最近 40 笔非铸造/销毁的上场转账金额 */
export class ShotHistory {
  constructor(size = HIST) { this.size_ = size; this.list = []; }
  push(v) { this.list.push(v); if (this.list.length > this.size_) this.list.shift(); }
  max() { return this.list.length ? Math.max(...this.list) : 0; }
  get size() { return this.list.length; }
  get ready() { return this.list.length >= HIST_MIN; }
  clear() { this.list.length = 0; }
}

/**
 * 把一笔上场转账分类为动作，并在需要时更新射门历史
 * @returns {{kind:string, goal?:boolean, from:{team,idx}|null, to:{team,idx}|null}}
 */
export function classify(ev, hist) {
  const from = ev.from.toLowerCase() === ZERO ? null : seat(ev.from);
  const to = ev.to.toLowerCase() === ZERO ? null : seat(ev.to);
  let r;
  if (!from && to) r = { kind: 'throw' };
  else if (from && !to) r = { kind: 'out' };
  else if (!from && !to) r = { kind: 'out' };
  else if (hist.ready && ev.amount > hist.max()) r = { kind: 'shot', goal: parseInt(ev.hash.slice(-1), 16) <= 4 };
  else r = { kind: from.team === to.team ? 'pass' : 'steal' };
  if (from && to) hist.push(ev.amount);
  return { ...r, from, to };
}

const TN = (i) => (i == null ? null : t('team' + i));
/** 映射原因说明（详情卡打开时按当前语言现算；extra 来自引擎保存的 reasonArgs） */
export function reasonText(ev, kind, extra = {}) {
  const f = ev.from.toLowerCase(), tt = ev.to.toLowerCase();
  const tail = (a) => t('tail', { c: a.slice(-1) });
  const v = { f: tail(f), t: tail(tt), tf: TN(teamOfAddr(f)), tt: TN(teamOfAddr(tt)) };
  switch (kind) {
    case 'throw': return t('rThrow', v);
    case 'out': return t('rOut', { ...v, tf: v.tf ?? t('none') });
    case 'pass': return t('rPass', v);
    case 'steal': return t('rSteal', v);
    case 'shot': return t('rShot', { n: extra.histSize ?? 40, max: extra.prevMax ?? '—', h: ev.hash.slice(-1), res: t(extra.goal ? 'rGoal' : 'rSaved') });
    case 'crowd': return t('rCrowd', { ...v, tf: v.tf ?? t('mint') });
    default: return '';
  }
}
