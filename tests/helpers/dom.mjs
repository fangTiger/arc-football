// 最小 DOM 替身：验证组件行为，禁止任何动态 HTML 写入。
export class Element {
  constructor(tag) { this.tagName = tag; this.children = []; this.attrs = {}; this.style = {}; this.listeners = {}; this.hidden = false; this.value = ''; this.dataset = {}; this._text = ''; this.classes = new Set(); this.classList = { add: (...xs) => xs.forEach(x => this.classes.add(x)), remove: (...xs) => xs.forEach(x => this.classes.delete(x)), contains: x => this.classes.has(x), toggle: (x, v = !this.classes.has(x)) => v ? this.classes.add(x) : this.classes.delete(x) }; }
  set innerHTML(_) { throw new Error('禁止 HTML 写入'); }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  append(...xs) { for (const x of xs) { x.parentNode = this; this.children.push(x); } }
  prepend(x) { x.parentNode = this; this.children.unshift(x); }
  replaceChildren(...xs) { this._text = ''; this.children = []; this.append(...xs); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, fn) { (this.listeners[k] ??= []).push(fn); }
  fire(k, props = {}) { for (const fn of this.listeners[k] ?? []) fn({ target: this, preventDefault() {}, stopPropagation() {}, ...props }); }
  focus() { globalThis.document.activeElement = this; }
  contains(x) { return x === this || this.children.some(c => c.contains(x)); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 500, height: 380 }; }
  setPointerCapture() {}
  querySelectorAll() { return []; }
}
export function installDom() {
  const elements = new Map(['lookup', 'lookupBtn', 'card'].map(id => [id, new Element('section')]));
  const events = new Element('document');
  globalThis.document = { hidden: false, addEventListener: events.addEventListener.bind(events), fire: events.fire.bind(events), body: new Element('body'), documentElement: new Element('html'), getElementById: id => elements.get(id), createElement: tag => new Element(tag), createElementNS: (_, tag) => new Element(tag), querySelector: () => null, querySelectorAll: () => [] };
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.location = { href: 'https://example.test/?net=testnet&lang=en#match' };
  globalThis.history = { state: null, replaceState: (_, __, url) => { globalThis.location.href = String(url); } };
  return elements;
}
export function find(root, pred) { if (pred(root)) return root; for (const child of root.children) { const r = find(child, pred); if (r) return r; } }
