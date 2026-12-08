// 终场战报：仅消费引擎快照，最近三场只留在内存；图片和分享均在本地生成。
import { bus } from '../bus.js';
import { t, lang } from '../i18n.js';
let drawMatchReport;

function el(tag, cls) { const e = document.createElement(tag); if (cls) e.className = cls; return e; }

export function createReport({ getUrl = () => location.origin + location.pathname } = {}) {
  const root = document.getElementById('report'), entry = document.getElementById('reportBtn'), notice = document.getElementById('reportNotice');
  const reports = [], labels = [];
  let opened = false, current = null, objectUrl = '', blob = null, file = null, revision = 0, noticeTimer = 0, feedbackTimer = 0, focusBefore = null;
  let venueCard = null;
  let tvMode = document.body.classList.contains('tv');
  const tv = () => tvMode || document.body.classList.contains('tv');
  const pageUrl = () => String(getUrl()).split(/[?#]/)[0];
  function button(key, action) {
    const b = el('button'); b.type = 'button'; labels.push([b, key]); b.addEventListener('click', action); return b;
  }
  const heading = el('h2'), top = el('header', 'report-top'), closeBtn = button('close', close);
  heading.id = 'reportTitle'; root.setAttribute('aria-labelledby', heading.id); top.append(heading, closeBtn);
  const nav = el('nav', 'report-nav'), previous = button('rpPrevious', () => move(1)), next = button('rpNext', () => move(-1)), matchLabel = el('span', 'num');
  nav.append(previous, matchLabel, next);
  const image = el('img'), actions = el('div', 'report-actions'), download = el('a'), feedback = el('p', 'report-feedback'), hint = el('p', 'report-hint');
  image.width = 1200; image.height = 675; image.alt = t('rpPreview'); image.hidden = true;
  download.id = 'reportDownload'; download.setAttribute('aria-disabled', 'true'); labels.push([download, 'rpDownload']);
  const copy = button('rpCopy', async () => {
    if (!blob) return;
    try { await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]); message('rpCopied'); } catch { message('rpCopyFail'); }
  });
  copy.id = 'reportCopy';
  const share = button('rpShare', async () => {
    if (!file) return;
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') message('rpShareFail'); }
  });
  share.id = 'reportShare';
  const post = button('rpPost', () => {
    const r = selected(); if (!r) return;
    const text = t('rpPostText', { n: r.match, a: r.score[0], b: r.score[1], seen: r.seen });
    window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(pageUrl()), '_blank', 'noopener');
  });
  post.id = 'reportPost';
  actions.append(download, copy, share, post); feedback.setAttribute('role', 'status'); feedback.setAttribute('aria-live', 'polite');
  root.replaceChildren(top, nav, image, actions, hint, feedback);
  function selected() { return reports.find(r => r.match === current); }
  function message(key) {
    clearTimeout(feedbackTimer); feedback.textContent = t(key);
    feedbackTimer = setTimeout(() => { feedback.textContent = ''; }, 1800);
  }
  function texts() {
    heading.textContent = venueCard ? venueCard.title() : t('rpTitle'); notice.textContent = t('rpNotice');
    nav.hidden = post.hidden = hint.hidden = !!venueCard;
    actions.hidden = !!venueCard?.previewOnly;
    entry.disabled = !reports.length; entry.hidden = tv();
    entry.setAttribute('title', t(reports.length ? 'rpButton' : 'rpUnavailable')); entry.setAttribute('aria-label', t('rpButton'));
    for (const [node, key] of labels) node.textContent = t(key);
    hint.textContent = t('rpPostHint'); image.alt = t('rpPreview'); nav.setAttribute('aria-label', t('rpHistory'));
    const r = selected(), index = reports.findIndex(r => r.match === current);
    matchLabel.textContent = r ? t('rpMatchScore', { n: r.match, a: r.score[0], b: r.score[1] }) : '';
    previous.disabled = index < 0 || index >= reports.length - 1; next.disabled = index <= 0;
    copy.hidden = !(navigator.clipboard?.write && window.ClipboardItem);
  }
  function release() {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = ''; blob = file = null; image.removeAttribute('src'); image.hidden = true;
    download.removeAttribute('href'); download.setAttribute('aria-disabled', 'true'); copy.disabled = true; share.hidden = true;
  }
  function render() {
    const r = selected(), card = venueCard;
    if (!opened || (!r && !card)) return;
    const token = ++revision, canvas = el('canvas');
    release(); texts(); feedback.textContent = t('rpRendering');
    function paint(draw) {
      if (token !== revision || !opened) return;
      draw();
      canvas.toBlob(value => {
        // 关闭、换场或换语言后，过期回调不能再创建 URL 或覆盖预览。
        if (token !== revision || !opened) return;
        if (!value) { message('rpRenderFail'); return; }
        blob = value; objectUrl = URL.createObjectURL(value); image.setAttribute('src', objectUrl); image.hidden = false;
        feedback.textContent = '';
        if (card?.previewOnly) return;
        const filename = card?.filename ?? `arc-night-match-${r.match}.png`;
        download.setAttribute('href', objectUrl); download.setAttribute('download', filename); download.setAttribute('aria-disabled', 'false');
        copy.disabled = false;
        file = typeof File === 'function' ? new File([value], filename, { type: 'image/png' }) : null;
        try { share.hidden = !(file && navigator.canShare?.({ files: [file] })); } catch { share.hidden = true; }
      }, 'image/png');
    }
    if (card) {
      paint(() => card.draw(canvas));
      return;
    }
    const draw = () => drawMatchReport(canvas, r, { t, lang: lang(), url: pageUrl() });
    if (drawMatchReport) paint(draw);
    else void import('./report-card.js').then(({ drawReport }) => {
      drawMatchReport = drawReport;
      paint(draw);
    }).catch(() => { if (token === revision && opened) message('rpRenderFail'); });
  }
  function show() {
    if (!opened) focusBefore = document.activeElement;
    opened = true; root.hidden = false; notice.hidden = true;
    render(); closeBtn.focus({ preventScroll: true });
  }
  function open(index = 0) {
    const r = reports[index]; if (tv() || !r) return;
    venueCard = null; root.removeAttribute('data-venue-report');
    current = r.match; show();
  }
  function close() {
    if (!opened) return;
    opened = false; revision++; root.hidden = true; clearTimeout(feedbackTimer); release(); feedback.textContent = '';
    venueCard = null; root.removeAttribute('data-venue-report');
    if (root.contains(document.activeElement) && !tv()) focusBefore?.focus?.({ preventScroll: true });
  }
  function move(delta) { open(reports.findIndex(r => r.match === current) + delta); }
  entry.addEventListener('click', () => open()); notice.addEventListener('click', () => open());
  root.addEventListener('keydown', event => {
    if (venueCard && event.key === 'Escape') { event.stopPropagation(); close(); }
  });
  bus.on('report:card', card => {
    if (tv()) return;
    venueCard = card;
    root.setAttribute('data-venue-report', '');
    show();
  });
  bus.on('report:close-card', card => { if (venueCard === card) close(); });
  bus.on('fulltime', ({ report }) => {
    if (!report) return;
    const index = reports.findIndex(r => r.match === report.match);
    if (index >= 0) reports.splice(index, 1);
    reports.unshift(structuredClone(report)); reports.splice(3);
    if (opened && !venueCard && !selected()) current = reports[0].match;
    texts(); if (opened && !venueCard) render();
    clearTimeout(noticeTimer); notice.hidden = tv() || opened;
    if (!notice.hidden) noticeTimer = setTimeout(() => { notice.hidden = true; }, 15000);
  });
  bus.on('report:update', report => {
    const index = reports.findIndex(r => r.match === report.match); if (index < 0) return;
    reports[index] = structuredClone(report); if (opened && !venueCard && current === report.match) render();
  });
  bus.on('lang', () => { texts(); if (opened) render(); });
  bus.on('tv', value => { tvMode = !!value; entry.hidden = tv(); if (tv()) { notice.hidden = true; clearTimeout(noticeTimer); close(); } });
  texts(); release();
  return { open, close, isOpen: () => opened, list: () => structuredClone(reports), state: () => ({ open: opened, match: current, index: reports.findIndex(r => r.match === current), count: reports.length, url: objectUrl }) };
}
