const postcard = { 1: 'write', 2: 'stamp', 3: 'stamp', 4: 'settled' };
const stampColors = { EUR: '#842b48', GBP: '#a94636', USD: '#416768', SGD: '#6a7747' };

export function holidayAction(id, row) {
  const { kind, type, amount } = row;
  switch (id) {
    case 'mint':
      if (type === 'press') return { shape: 'coin', count: row.coins };
      if (type === 'furnace') return { shape: 'log', height: row.flame };
      break;
    case 'bridge':
      if (row.direction) return { shape: row.direction === 'in' ? 'treeCar' : 'luggageCar', reverse: row.direction === 'out' };
      break;
    case 'dock':
      if (type === 'add' || type === 'remove') return { shape: 'cargo', reverse: type === 'remove' };
      break;
    case 'exchange':
      if (row.price > 0) return { shape: 'candle', color: row.direction === 'sell' ? '#8fc5dc' : '#f2bd71' };
      break;
    case 'fx':
      if (kind === 'counter') return { shape: 'card', variant: postcard[row.counter], reverse: row.counter === 4 };
      if (kind === 'settlement') return { shape: 'card', variant: 'settled', reverse: true };
      break;
    case 'vault':
      if (type === 'batch' || type === 'withdraw' || type === 'credit') return { shape: 'sleigh', reverse: type === 'credit' };
      if (type === 'deposit') return { shape: 'sack' };
      break;
    case 'lighthouse':
      if (type === 'beam' || type === 'pod') return { shape: 'gift' };
      break;
    case 'vending':
      if (type === 'sale') return { shape: 'cocoa', height: Math.max(.3, Math.min(2, .6 + Math.log10(1 + amount))) };
      break;
    case 'launchpad':
      if (kind === 'launch') return { shape: 'cracker' };
      break;
    case 'keys':
      if (type === 'recycle') return { shape: 'star' };
      if (type === 'grind' || type === 'master') return { shape: 'key', color: type === 'master' ? '#d06660' : undefined };
      break;
    case 'gold':
      if (type === 'price') return { shape: 'bell', lower: row.direction === 'sell' };
      if (type === 'mint') return { shape: 'gold' };
      break;
    case 'apartments':
      if (kind === 'deploy') return { shape: 'treeCar' };
      if (kind === 'operation' && row.success === false) return { shape: 'candleOut' };
      if (kind === 'operation' && row.paymaster && !/^0x0+$/.test(row.paymaster)) return { shape: 'card' };
      if (kind === 'operation') return { shape: 'candle' };
      break;
    case 'workshop':
      if (kind === 'workshopLaunch' || kind === 'workshopUpgrade') {
        const variant = Number.parseInt(row.address?.at(-1), 16) % 8 || 0;
        return { shape: 'toy', variant, color: kind === 'workshopUpgrade' ? '#a44849' : undefined };
      }
      if (kind === 'workshopEstablish' || kind === 'workshopHandover') return { shape: 'tag' };
      break;
    case 'lending':
      if (kind === 'lendingLiquidate') return { shape: 'ice' };
      if (kind === 'lendingSupply' || kind === 'lendingWithdraw') return { shape: 'passbook', reverse: kind === 'lendingWithdraw' };
      break;
    case 'agents':
      if (kind === 'agentRegistration') return { shape: 'paperRing', color: row.batch ? '#989498' : undefined };
      if (kind === 'agentFeedback') return { shape: 'star' };
      break;
    case 'gallery':
      if (row.ref) return { shape: 'gingerbread' };
      break;
    case 'post':
      if (kind === 'account') return { shape: 'wreath' };
      if (kind === 'in' || kind === 'out') return { shape: 'card', color: stampColors[row.currency], variant: row.currency, reverse: kind === 'in' };
      break;
  }
}

export function rallyPrices(prices, date) {
  const year = date.getFullYear() - Number(date.getMonth() === 0);
  const start = +new Date(year, 11, 24), stop = +new Date(year + 1, 0, 6);
  if (+date < start || +date >= stop) return [];
  return [...prices].flatMap(([key, points]) => {
    const ordered = points.filter(({ at, price }) => at >= start && at <= +date && price > 0).sort((a, b) => a.at - b.at);
    if (!ordered.length) return [];
    const { price: first } = ordered[0], { price: last, label } = ordered.at(-1);
    return [{ key, label, first, last, change: last / first - 1 }];
  });
}
