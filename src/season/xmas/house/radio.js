import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { ExtrudeGeometry } from 'three/src/geometries/ExtrudeGeometry.js';
import { Shape } from 'three/src/extras/core/Shape.js';
import { lang } from '../../../i18n.js';
import { sideTable } from './room-furniture.js';
import { parts } from './room-parts.js';
import { canvasSurface } from './room-materials.js';

export const radioBodyBounds = [[-.307, .012, -.169], [.307, .427, .175]];

function cabinet() {
  const profile = new Shape();
  profile.moveTo(-.282, .038);
  profile.lineTo(-.282, .312);
  profile.bezierCurveTo(-.285, .421, .286, .421, .282, .312);
  profile.lineTo(.282, .038);
  profile.closePath();
  return new ExtrudeGeometry(profile, { depth: .269, curveSegments: 18, bevelEnabled: true,
    bevelThickness: .017, bevelSize: .018, bevelSegments: 3 }).translate(0, 0, -.147);
}

function dialFace() {
  const surface = canvasSurface(256, 160, '#d8be91');
  if (!surface) return null;
  const { ctx, map } = surface;
  ctx.strokeStyle = '#4b3324';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 232, 136);
  ctx.strokeStyle = '#62462c';
  ctx.fillStyle = '#3b3023';
  ctx.font = '17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('88  92  96  100  104  108', 128, 49);
  for (let i = 0; i < 29; i++) {
    const x = 21 + i * 7.65;
    ctx.beginPath();
    ctx.moveTo(x, 60);
    ctx.lineTo(x, i % 4 ? 73 : 82);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(19, 96);
  ctx.lineTo(236, 96);
  ctx.stroke();
  ctx.font = 'small-caps 24px Georgia, serif';
  ctx.fillText('SW  ·  FM', 128, 128);
  return map;
}

export function createRadioModel(root, materials) {
  const model = new Group();
  model.name = 'house-radio';
  model.position.set(-2.25, .62, -1.05);
  model.rotation.y = .90;
  root.add(model);
  const solids = parts(model, materials), put = solids.local();
  sideTable(solids.local(0, -.62, 0), .36, .62);
  solids.custom(cabinet(), 'radioWood', undefined, 0x765042);
  put('rounded', 0x664435, 0, .038, -.012, .607, .052, .311, 0, 0, 0, 'wood');
  put('rounded', 0x926e56, -.106, .214, .128, .325, .282, .040, 0, 0, 0, 'wood');
  put('rounded', 0x9d8669, -.106, .214, .154, .300, .255, .016, 0, 0, 0, 'linen');
  for (let i = 0; i < 5; i++) {
    put('rounded', 0xc2a27e, -.106, .118 + .047 * i, .165, .284, .006, .009, 0, 0, 0, 'brass');
  }
  put('rounded', 0xbba179, .167, .266, .138, .198, .157, .033, 0, 0, 0, 'brass');
  const map = dialFace();
  materials?.own(map);
  const dialMaterial = new MeshStandardMaterial({ color: 0xf0ddba, emissive: 0xffc98a, emissiveIntensity: .1,
    map, emissiveMap: map, roughness: .47 });
  const dial = new Mesh(new BoxGeometry(.169, .125, .013), dialMaterial);
  dial.name = 'house-radio-dial';
  dial.position.set(.167, .266, .157);
  model.add(dial);
  put('box', 0x9f4237, .184, .265, .166, .004, .082, .007);
  for (const x of [.122, .216]) {
    put('lathe', 0x51423c, x, .119, .16, .065, .046, .065, 0, Math.PI / 2, 0, 'matte');
    put('cylinder', 0x997a58, x, .119, .184, .038, .006, .038, 0, Math.PI / 2, 0, 'brass');
  }
  solids.bake();
  return {
    model,
    update(dt, playing) {
      const intensity = playing ? 1.25 : .1;
      dialMaterial.emissiveIntensity += (intensity - dialMaterial.emissiveIntensity) * (1 - Math.exp(-dt * 8));
    },
  };
}

export function createRadioControl(model, camera, radio) {
  const element = document.createElement('div');
  element.className = 'house-radio-control';
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.house = 'radio-next';
  button.setAttribute('aria-describedby', 'house-radio-track');
  const tooltip = document.createElement('span');
  tooltip.id = 'house-radio-track';
  tooltip.className = 'house-radio-track';
  tooltip.role = 'tooltip';
  const caption = document.createElement('small');
  tooltip.append(caption);
  const lines = ['en', 'zh-CN'].map(language => {
    const line = document.createElement('span');
    line.lang = language;
    tooltip.append(line);
    return line;
  });
  element.append(button, tooltip);
  const corner = new Vector3();
  let panels = [];
  let track;
  return {
    element,
    localize() {
      const label = lang() === 'zh' ? '收音机 · 下一首' : 'Radio · Next track';
      button.setAttribute('aria-label', label);
      caption.textContent = lang() === 'zh' ? '正在播放' : 'Now playing';
    },
    update() {
      if (!element.isConnected) return;
      // 将按钮贴合刻度盘和木壳正面，保留模型的可见细节。
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      const [min, max] = radioBodyBounds;
      for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) {
        model.localToWorld(corner.set(x, y, z)).project(camera);
        const px = (1 + corner.x) * innerWidth / 2, py = (1 - corner.y) * innerHeight / 2;
        left = Math.min(left, px);
        right = Math.max(right, px);
        top = Math.min(top, py);
        bottom = Math.max(bottom, py);
      }
      if (!panels.length || !panels[0].isConnected) {
        panels = Array.from(element.parentElement.querySelectorAll('.house-list, .house-kit'));
      }
      let hit = [Math.max(0, left), Math.max(0, top), Math.min(innerWidth, right), Math.min(innerHeight, bottom)];
      let safeLeft = 8;
      for (const panel of panels) {
        const rect = panel.getBoundingClientRect();
        hit = visibleSection(hit, rect);
        if (panel.classList.contains('house-list') && rect.bottom > top - 130 && rect.left < right && innerWidth > 590)
          safeLeft = rect.right + 12;
      }
      const [x, y, r, b] = hit;
      element.hidden = r - x < 10 || b - y < 10;
      const side = safeLeft > 8 && r + 310 < innerWidth;
      element.classList.toggle('house-radio-side', side);
      if (side) safeLeft = Math.max(safeLeft, r + 10);
      element.style.setProperty('--radio-left', x + 'px');
      element.style.setProperty('--radio-safe', safeLeft + 'px');
      const half = Math.min(150, innerWidth * .35);
      const anchor = (r + x) / 2;
      const labelCenter = Math.min(innerWidth - 8 - half, Math.max(safeLeft + half, anchor));
      tooltip.style.setProperty('--exhibit-tip', Math.max(9, Math.min(2 * half - 9, anchor - labelCenter + half)) + 'px');
      element.style.top = y + 'px';
      element.style.width = Math.max(0, r - x) + 'px';
      element.style.height = Math.max(0, b - y) + 'px';
      const current = radio.track;
      if (current === track) return;
      track = current;
      lines[0].textContent = track ? track.title + ' · ' + track.performer : 'Waiting for a track';
      lines[1].textContent = track ? track.titleZh + ' · ' + track.performerZh : '等待曲目';
    },
  };
}

// 透明热区只占被看见的机壳，经过清单和工具卡时保留最大的外露部分。
function visibleSection(rect, panel) {
  const [left, top, right, bottom] = rect;
  if (panel.right <= left || panel.left >= right || panel.bottom <= top || panel.top >= bottom) return rect;
  const sections = [
    [left, top, panel.left, bottom], [panel.right, top, right, bottom],
    [left, top, right, panel.top], [left, panel.bottom, right, bottom],
  ];
  const area = ([x, y, r, b]) => Math.max(0, r - x) * Math.max(0, b - y);
  return sections.reduce((largest, section) => area(section) > area(largest) ? section : largest);
}
