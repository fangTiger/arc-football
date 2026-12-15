import { Group, Vector3 } from 'three';
import { lang } from '../../../../i18n.js';
import { parts } from '../room-parts.js';
import { candle } from '../room-hearth.js';
import { hangModel, embroider, hookX, createSpinningTop, drawPalm } from './stockings.js';
import { bootprints, layPlate, morningLetter, letterSpot, plateSpot } from './treats.js';
import { fabrics, contents, bank, hangStocking, takeStocking, plateFor, serve, stockingsFor, unpackStocking } from './mantel-state.js';
import { icon, optionRow, withHouseType } from '../interface.js';
import './mantel.css';

const local = (en, zh) => lang() === 'zh' ? zh : en;
const label = sock => sock.name || local('To whoever lives here', '致住在这里的你');
function element(parent, tag, text, key) {
  const node = document.createElement(tag);
  if (key) node.dataset.mantel = key;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}
function button(parent, text, key, click) {
  const b = element(parent, 'button', text, key);
  b.type = 'button';
  if (click) b.onclick = click;
  return b;
}

function draggable(source, selector, accept) {
  source.onpointerdown = e => {
    if (e.button || source.disabled) return;
    const ghost = source.cloneNode(true);
    ghost.removeAttribute('data-mantel');
    ghost.className = 'mantel-ghost';
    const copy = ghost.querySelector('canvas');
    if (copy) copy.getContext('2d').drawImage(source.querySelector('canvas'), 0, 0);
    source.closest('.house-ui').append(ghost);
    source.setPointerCapture(e.pointerId);
    source.onpointermove = p => {
      ghost.style.left = p.clientX + 'px';
      ghost.style.top = p.clientY + 'px';
    };
    source.onpointermove(e);
    source.onlostpointercapture = () => { ghost.remove(); source.onpointermove = source.onpointerup = null; };
    source.onpointerup = p => {
      const target = document.elementFromPoint(p.clientX, p.clientY)?.closest(selector);
      ghost.remove();
      if (target) accept(target);
    };
  };
}

function clearGroup(root) {
  const owned = new Set();
  root.traverse(obj => {
    if (obj.geometry) owned.add(obj.geometry);
    if (obj.material) owned.add(obj.material);
    if (obj.material?.map) owned.add(obj.material.map);
    if (obj.isInstancedMesh) owned.add(obj);
  });
  root.clear();
  for (const item of owned) item.dispose();
}

export function createMantel({ ui, s, view, scene, camera, save, refresh, audio, task, station, fire, date }) {
  const root = new Group(), anchors = [], point = new Vector3();
  root.name = 'family-mantel';
  const toy = new Group(), top = createSpinningTop(toy);
  scene.add(root, toy);
  let previous, stitch, fresh, editing, name = '', fabric = 'fair', selection, cookies, opened;
  function syncModels(socks, plate) {
    const key = JSON.stringify([socks, lang(), view.eve, view.morning, s.morning.stockings, plate, s.treats]);
    if (key === previous && fresh == null) return;
    previous = key;
    clearGroup(root);
    const batch = parts(root);
    const put = batch.local(-.51, 0, -2.54);
    // 雪景球下方的镶铜木托在拆礼物前就摆好。
    put('cylinder', 0x693626, .437, 1.506, .19, .31, .042, .31);
    put('cylinder', 0xdaac67, .437, 1.531, .19, .301, .009, .301);
    if (view.eve) for (const x of [-.745, -.328, .266, .687]) candle(put, x, 1.493, .306, .62);
    if (plate) layPlate(batch, plate, s.treats?.cookies);
    if (view.morning) {
      morningLetter(root);
      bootprints(batch);
    }
    batch.bake();
    stitch = undefined;
    for (const sock of socks) {
      const full = view.morning && !s.morning.stockings.includes(sock.hook);
      const animate = hangModel(root, sock, label(sock), full, sock.hook === fresh);
      if (animate) stitch = animate;
    }
    fresh = undefined;
  }

  function pin(node, xyz) {
    node.classList.add('mantel-pin');
    anchors.push({ node, xyz });
    return node;
  }

  function update(dt) {
    top.update(dt);
    if (stitch && !stitch(dt)) stitch = undefined;
    for (const { node, xyz } of anchors) {
      point.fromArray(xyz).project(camera);
      node.hidden = Math.abs(point.z) > 1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1;
      node.style.left = (1 + point.x) * 50 + '%';
      node.style.top = (1 - point.y) * 50 + '%';
    }
  }

  function kit(title) {
    const card = element(ui, 'section', '', 'kit');
    card.className = 'house-kit house-tag mantel-kit';
    card.dataset.leader = '';
    element(card, 'h3', title);
    return card;
  }
  function commit(sound) {
    audio.play(sound);
    save();
    refresh();
  }

  function stitchPanel(goal) {
    goal.textContent = local('Stitch a name, then drag the stocking to a hook', '绣上名字，拖到壁炉架的挂钩上');
    const panel = kit(local('Family stockings', '我家的长袜') + ' · ' + s.stockings.length + '/6');
    const choices = element(panel, 'div', '', 'fabrics');
    choices.setAttribute('role', 'group');
    const names = [local('Fair Isle', '费尔岛针织'), local('Cable knit', '麻花针织'),
      local('Red felt', '红毛毡'), local('Patchwork', '拼布')];
    fabrics.forEach((id, i) => {
      const choice = button(choices, names[i], id, () => { fabric = id; refresh(); });
      choice.setAttribute('aria-pressed', String(id === fabric));
      optionRow(choice, 'fabric-' + id);
    });
    const nameTag = element(panel, 'div', '', 'name-tag');
    const input = element(nameTag, 'input', '', 'name');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = local('Name · up to 12 letters', '名字 · 最多 12 个字');
    input.setAttribute('aria-label', local('Name to stitch', '要绣的名字'));
    input.value = name;
    const source = button(nameTag, '', 'sock');
    source.setAttribute('aria-label', local('Drag to a hook', '拖到挂钩上'));
    const preview = element(source, 'canvas');
    preview.width = 256;
    preview.height = 392;
    function draw() {
      name = [...input.value].slice(0, 12).join('');
      if (input.value !== name) input.value = name;
      const written = name;
      withHouseType('Kalam', written, () => {
        if (input.isConnected && name === written) embroider(preview, fabric, written);
      });
      source.disabled = !name.trim();
    }
    // 组合输入期间不改 DOM、不替换 value，保留系统候选窗与插入点。
    input.oninput = event => { if (!event.isComposing) draw(); };
    input.oncompositionend = draw;
    draw();
    function hang(hook) {
      if (!name.trim()) return input.focus();
      if (!hangStocking(s, { hook, name, fabric }, date(), editing)) return;
      fresh = hook;
      name = '';
      editing = undefined;
      commit('paper');
    }
    draggable(source, '[data-hook]', target => hang(Number(target.dataset.hook)));
    for (let hook = 0; hook < 6; hook++) {
      const current = s.stockings.find(o => o.hook === hook);
      const edit = current && editing !== hook;
      const target = pin(button(ui, '', '', () => {
        if (!edit) return hang(hook);
        editing = hook;
        name = current.name;
        fabric = current.fabric;
        refresh();
      }), [hookX(hook), 1.312, -2.03]);
      target.dataset.hook = hook;
      if (edit) target.insertAdjacentHTML('afterbegin', icon('pencil'));
      target.setAttribute('aria-label', edit ? local('Edit ', '修改') + current.name : local('Hook ', '挂钩 ') + (hook + 1));
    }
    if (editing != null) {
      button(panel, local('Save changes', '保存修改'), 'change', () => hang(editing)).className = 'house-primary';
      button(panel, local('Take down', '取下'), 'remove', () => {
        if (!takeStocking(s, editing, date())) return;
        editing = undefined;
        name = '';
        commit('paper');
      });
    } else element(panel, 'small', local('Tap a pencil to edit a stocking.', '点挂钩上的笔可以修改长袜。'));
  }

  function treatPanel(goal) {
    selection ??= s.treats?.set || 'us';
    cookies ??= [...(s.treats?.cookies || [])];
    const panel = kit(local('A little supper', '留一份点心'));
    const uk = selection === 'uk';
    for (const [id, title] of [['us', local('Milk & cookies', '牛奶和饼干')], ['uk', local('Mince pie & hot tea', '百果馅饼和热茶')]]) {
      const choice = button(panel, title, id, () => { selection = id; refresh(); });
      choice.setAttribute('aria-pressed', String(id === selection));
      optionRow(choice, 'treat-' + id);
    }
    if (!uk) {
      element(panel, 'p', local('Pick three cookies', '挑三块饼干') + ' · ' + cookies.length + '/3');
      const types = [local('Iced', '糖霜饼干'), local('Gingerbread', '姜饼'), local('Shortbread', '黄油酥饼')];
      types.forEach((type, i) => {
        const pick = button(panel, type + ' × ' + cookies.filter(n => n === i).length, '', () => {
          cookies.push(i);
          audio.play('wood');
          refresh();
        });
        pick.dataset.cookie = i;
        pick.disabled = cookies.length >= 3;
      });
      if (cookies.length) button(panel, local('Undo', '撤销'), 'undo', () => { cookies.pop(); refresh(); });
    }
    element(panel, 'p', local('+ A carrot for the reindeer', '另加一根给驯鹿的胡萝卜'));
    const serveButton = button(panel, local('Set the plate', '放上点心盘'), 'serve', () => {
      if (serve(s, selection, cookies, date())) commit('glass');
    });
    serveButton.className = 'house-primary';
    serveButton.disabled = !uk && cookies.length !== 3;
    goal.textContent = s.treats ? local('Supper is waiting by the fire', '炉边的点心已经摆好了') :
      local('Leave a little supper by the fire', '在炉边给他留点心');
  }

  function bankPanel(goal) {
    goal.textContent = s.bankedAt ? local('Only embers now. The chimney is clear.', '只剩余烬，烟囱已经畅通。') :
      local('Drag the poker across the logs', '把拨火棍拖到木柴上，拨散炉火');
    if (s.bankedAt) return;
    const poker = pin(button(ui, '', 'poker'), [-1.76, .65, -2.06]);
    poker.setAttribute('aria-label', local('Fire poker', '拨火棍'));
    const move = () => {
      if (!bank(s, date())) return;
      fire.poke();
      commit('poke');
    };
    pin(button(ui, local('Spread logs', '拨散木柴'), 'embers', move), [-.51, .46, -2.03]);
    draggable(poker, '[data-mantel=embers]', move);
  }

  function morningPanel(socks, plate, goal) {
    if (view.task === 'unpack') goal.textContent = local('Choose a stocking to empty into your hand', '点一只长袜，把里面的东西倒进掌心');
    pin(button(ui, '', 'reply', () => task('reply')), letterSpot).setAttribute('aria-label', local('Open letter', '打开回信'));
    if (plate === 'note') {
      const note = element(ui, 'aside', local('Next year, a mince pie would be lovely. — F.C.', '明年要是有块百果馅饼就好啦。—— 圣诞老爹'), 'note');
      pin(note, [plateSpot[0], .35, plateSpot[2]]);
    }
    for (const sock of socks) {
      const done = s.morning.stockings.includes(sock.hook);
      const b = pin(button(ui, '', '', () => {
        opened = sock.hook;
        if (view.task !== 'unpack') return task('unpack');
        if (unpackStocking(s, opened, date())) commit('paper');
        else refresh();
      }), [hookX(sock.hook), 1.093, -2.014]);
      b.dataset.openHook = sock.hook;
      b.setAttribute('aria-label', label(sock));
      if (view.task === 'unpack') element(b, 'span', (done ? '✓ ' : '') + label(sock)).className = 'house-exhibit';
    }
    if (view.task !== 'unpack' || opened == null) return;
    const sock = socks.find(o => o.hook === opened);
    if (!sock) return;
    if (unpackStocking(s, opened, date())) {
      audio.play('paper');
      save();
      return refresh();
    }
    const panel = kit(label(sock));
    panel.classList.replace('house-tag', 'house-cloth');
    const tray = element(panel, 'div', '', 'contents');
    drawPalm(element(tray, 'canvas'));
    const hint = element(panel, 'p', local('Tap each little treasure', '点一点掌心里的小玩意'));
    const names = [local('Candy cane', '拐杖糖'), local('Wooden top', '小木陀螺'), local('Walnut', '核桃'),
      local('Three chocolate coins', '三枚巧克力金币'), local('Tangerine', '砂糖橘')];
    contents.forEach((id, i) => {
      const item = button(tray, names[i], id, () => {
        audio.play(i === 3 ? 'metal' : 'wood');
        item.classList.toggle('opened');
        hint.textContent = names[i];
        if (id === 'top') {
          top.start();
          station(5);
        }
      });
      item.setAttribute('aria-label', names[i]);
      item.title = names[i];
      item.onfocus = item.onpointerenter = () => { hint.textContent = names[i]; };
      item.style.animationDelay = i * .32 + 's';
      const icon = element(item, 'i');
      icon.setAttribute('aria-hidden', 'true');
    });
  }

  function render() {
    anchors.length = 0;
    if (view.task !== 'stockings') { editing = undefined; name = ''; }
    if (view.task !== 'treats') selection = cookies = undefined;
    if (!view.morning) { opened = undefined; toy.visible = false; }
    const socks = stockingsFor(s, view.morning), plate = plateFor(s, view.morning && view.task !== 'treats');
    syncModels(socks, plate);
    if (view.help) return;
    const goal = ui.querySelector('.house-goal');
    if (view.station === 5 && toy.visible && !view.task) {
      const spin = pin(button(ui, '', 'spin', () => { top.start(); audio.play('wood'); }), [-1.428, .62, .199]);
      spin.setAttribute('aria-label', local('Spin again', '再转一次'));
      goal.textContent = local('Tap the wooden top to spin it again', '点小木陀螺，再转一次');
    } else if (view.task === 'stockings') stitchPanel(goal);
    else if (view.task === 'treats') treatPanel(goal);
    else if (view.task === 'bank') bankPanel(goal);
    else if (view.morning && (view.task === 'unpack' || (!view.task && [0, 2].includes(view.station)))) morningPanel(socks, plate, goal);
    update(0);
  }
  return { render, update, dispose() {
    for (const group of [root, toy]) { clearGroup(group); group.removeFromParent(); }
  } };
}
