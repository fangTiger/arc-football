import { bus } from '../bus.js';
import { shortHex } from './hex-chip.js';
import { watchCopy } from './watch-copy.js';
import { getWatchStore, NOTE_LIMIT, WATCH_LIMIT } from './watch-store.js';
import './watch-lookup.css';

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}
function button(label, action, className) {
  const el = element('button', className, label);
  el.type = 'button';
  el.addEventListener('click', action);
  return el;
}

export function createWatchLookup(net, open) {
  const store = getWatchStore(net);
  const root = element('section', 'lookup-watch');
  const heading = element('h3'), list = element('ul'), status = element('p', 'lookup-watch-status');
  heading.id = 'lookup-watch-title';
  root.setAttribute('aria-labelledby', heading.id);
  status.setAttribute('role', 'status');
  root.append(heading, list, status);
  let address = '', editing, message;
  const star = button('', () => {
    if (!address) return;
    if (isWatched()) store.remove(address);
    else if (!store.add(address)) { message = 'full'; paint(); }
  }, 'hex-icon lookup-watch-star');
  const starIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const shape = document.createElementNS(starIcon.namespaceURI, 'path');
  starIcon.setAttribute('viewBox', '0 0 24 24');
  starIcon.setAttribute('width', '16');
  starIcon.setAttribute('height', '16');
  starIcon.setAttribute('aria-hidden', 'true');
  shape.setAttribute('d', 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z');
  starIcon.append(shape);
  star.append(starIcon);

  const isWatched = () => store.addresses().some(item => item.address === address);
  function paintStar(copy = watchCopy()) {
    const selected = isWatched();
    star.title = copy[selected ? 'remove' : 'add'];
    star.setAttribute('aria-label', star.title);
    star.setAttribute('aria-pressed', String(selected));
  }
  function paint(focusAddress) {
    const copy = watchCopy(), rows = store.addresses();
    paintStar(copy);
    heading.textContent = copy.list;
    status.textContent = message ? copy[message] : rows.length ? '' : copy.empty;
    list.replaceChildren();
    for (const row of rows) {
      const li = element('li'), label = row.note || shortHex(row.address);
      const lookup = button(label, () => open(row.address), 'lookup-watch-address');
      lookup.title = row.address;
      const edit = button(copy.edit, () => { editing = row.address; paint(); });
      if (editing === row.address) {
        const form = element('form'), input = element('input');
        input.type = 'text'; input.maxLength = NOTE_LIMIT; input.value = row.note;
        input.setAttribute('aria-label', copy.note);
        const save = element('button', null, copy.save);
        save.type = 'submit';
        form.append(input, save, button(copy.cancel, () => { editing = null; paint(row.address); }));
        form.addEventListener('submit', event => {
          event.preventDefault();
          editing = null;
          store.rename(row.address, input.value);
          paint(row.address);
        });
        li.append(form);
        list.append(li);
        input.focus({ preventScroll: true });
        continue;
      }
      li.append(lookup, edit, button(copy.remove, () => {
        store.remove(row.address);
        list.querySelector('button')?.focus({ preventScroll: true });
      }, 'lookup-watch-remove'));
      list.append(li);
      if (focusAddress === row.address) edit.focus({ preventScroll: true });
    }
  }
  bus.on('watch:change', key => {
    if (key !== net) return;
    message = null;
    paint();
  });
  bus.on('lang', () => paint());
  paint();
  return {
    root,
    select(value, chip) {
      address = value;
      paintStar();
      chip?.append(star);
    },
  };
}
