import { lang } from '../i18n.js';

const copy = {
  zh: {
    add: '关注地址', remove: '取消关注地址', list: '我的关注', empty: '还没有关注的地址。',
    full: '最多关注 10 个地址', edit: '编辑备注', note: '备注', save: '保存', cancel: '取消',
    recap: '你离开以后', loading: '正在查看动态…', unavailable: '暂时无法查看动态',
    close: '关闭回顾', go: '去看看', stop: '结束回放', live: '关注地址动态', replay: '离开期间 · 回放',
    multiple: n => `${n} 个关注地址有新动态`,
    days: n => `近 ${n} 天`,
    duration: (n, unit) => `离开了 ${n} ${{ day: '天', hour: '小时', minute: '分钟' }[unit]}`,
    received: n => `收到 ${n ?? '—'} 笔`, sent: n => `发出 ${n ?? '—'} 笔`, calls: n => `调用 ${n ?? '—'} 次`,
    event: (name, direction, value) => direction === 'call' ? `${name}被调用` : `${name}${direction === 'received' ? '收到' : '发出'} ${value} USDC`,
  },
  en: {
    add: 'Watch address', remove: 'Unwatch address', list: 'My watchlist', empty: 'No watched addresses yet.',
    full: 'You can watch up to 10 addresses', edit: 'Edit note', note: 'Note', save: 'Save', cancel: 'Cancel',
    recap: 'While you were away', loading: 'Checking activity…', unavailable: 'Activity is unavailable',
    close: 'Dismiss recap', go: 'Go see', stop: 'End replay', live: 'Watchlist activity', replay: 'While you were away · Replay',
    multiple: n => `${n} watched addresses have new activity`,
    days: n => `Past ${n} ${n === 1 ? 'day' : 'days'}`,
    duration: (n, unit) => `Away for ${n} ${unit}${n === 1 ? '' : 's'}`,
    received: n => `Received ${n ?? '—'}`, sent: n => `Sent ${n ?? '—'}`, calls: n => `${n ?? '—'} contract ${n === 1 ? 'call' : 'calls'}`,
    event: (name, direction, value) => direction === 'call' ? `${name} was called` : `${name} ${direction} ${value} USDC`,
  },
};

export const watchCopy = () => copy[lang()] ?? copy.en;
