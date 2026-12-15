import { bus } from '../../bus.js';
import { getReceipt, receiptFee } from '../../chain/receipt.js';
import { fmtRaw6 } from '../../ui/format.js';
import { lang } from '../../i18n.js';
import { describeDetailCard } from '../../venue/hud/detail-card.js';
import { renderNode } from '../../venue/hud/nodes.js';

const copy = (zh, en) => lang() === 'zh' ? zh : en;

export function createTreeGift(net) {
  const dialog = document.createElement('dialog');
  dialog.className = 'xmas-gift-dialog';
  document.body.append(dialog);
  let selected, fee, request;
  function paint() {
    if (!selected) return;
    const { hash, block, payload, first, pile } = selected;
    const title = first ? copy('圣诞第一笔已观测转账', 'First observed Christmas transfer')
      : pile ? copy('树下礼物 · 原始交易', 'Christmas gift · Original transaction')
        : copy('树顶星 · 原始交易', 'Tree star · Original transaction');
    const card = describeDetailCard({
      detailTitle: title,
      ref: { tx: hash },
      block,
      fields: [
        { label: copy('金额', 'Amount'), value: fmtRaw6(payload.amountRaw) + ' USDC' },
        { label: 'From', value: payload.from, address: payload.from },
        { label: 'To', value: payload.to, address: payload.to },
        { label: copy('手续费', 'Network fee'), value: fee ?? '—' },
      ],
      seasonNote: first ? copy('这是本页在圣诞午夜之后观测到的第一笔 USDC 转账。',
        'This is the first USDC transfer this page observed after Christmas midnight.')
        : pile ? copy('礼物盒对应平安夜 18:00 后观测到的一笔 USDC 转账。',
          'This box marks one USDC transfer observed after 6 pm on Christmas Eve.')
          : copy('树顶星代表近一小时已观测到的最大一笔 USDC 转账。',
          'The tree star represents the largest USDC transfer observed in the past hour.'),
    }, { net, close: () => dialog.close() });
    dialog.setAttribute('aria-label', title);
    dialog.replaceChildren(renderNode(document, card));
  }
  const off = bus.on('season:gift', event => {
    if (!event?.payload || typeof event.payload.amountRaw !== 'bigint') return;
    request?.abort();
    const controller = request = new AbortController();
    selected = event;
    fee = undefined;
    paint();
    if (!dialog.open) dialog.showModal();
    void getReceipt(net, event.hash, controller.signal).then(receipt => {
      if (controller.signal.aborted || !dialog.open) return;
      fee = receiptFee(receipt).fee.toFixed(6) + ' USDC';
      paint();
    }).catch(() => {});
  });
  dialog.addEventListener('close', () => { request?.abort(); selected = undefined; });
  dialog.addEventListener('keydown', event => event.stopPropagation());
  const localize = bus.on('lang', paint);
  return () => { off(); localize(); request?.abort(); dialog.remove(); };
}
