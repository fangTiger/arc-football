import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { lang } from '../../../i18n.js';
import { table } from './room-furniture.js';
import { parts } from './room-parts.js';

export function createRadioModel(root) {
  const model = new Group();
  model.name = 'house-radio';
  model.position.set(-1.03, .77, -1.62);
  model.rotation.y = .18;
  root.add(model);
  const solids = parts(model), put = solids.local();
  table(solids.local(0, -.77, 0), .77, .53, .77);
  put('box', 0x633a2a, 0, .214, -.014, .592, .385, .296);
  put('box', 0x9d6343, 0, .395, -.014, .607, .031, .302);
  put('box', 0x49251b, 0, .041, -.012, .607, .043, .302);
  put('box', 0x34251e, -.107, .216, .144, .323, .284, .025);
  for (let i = 0; i < 7; i++) {
    put('box', i % 2 ? 0x936a4d : 0x755039, -.107, .107 + .037 * i, .161, .298, .014, .014);
  }
  put('box', 0xb27a45, .167, .275, .143, .195, .160, .032);
  const dialMaterial = new MeshStandardMaterial({ color: 0xcd914e, emissive: 0xff9c38, emissiveIntensity: .1 });
  const dial = new Mesh(new BoxGeometry(.163, .127, .016), dialMaterial);
  dial.name = 'house-radio-dial';
  dial.position.set(.167, .275, .162);
  model.add(dial);
  for (let i = 0; i < 5; i++) {
    put('box', 0x694225, .111 + .027 * i, .292, .175, .007, i % 2 ? .021 : .033, .007);
  }
  put('box', 0xbe4c31, .188, .264, .175, .008, .062, .007);
  for (const x of [.123, .221]) {
    put('cylinder', 0xe0aa65, x, .126, .165, .059, .041, .059, 0, Math.PI / 2);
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
  const lines = ['en', 'zh'].map(language => {
    const line = document.createElement('span');
    line.lang = language;
    tooltip.append(line);
    return line;
  });
  element.append(button, tooltip);
  const upper = new Vector3(), lower = new Vector3();
  let track;
  return {
    element,
    localize() {
      const label = lang() === 'zh' ? '收音机 · 下一首' : 'Radio · Next track';
      button.setAttribute('aria-label', label);
    },
    update() {
      if (!element.isConnected) return;
      // 将按钮贴合刻度盘和木壳正面，保留模型的可见细节。
      model.localToWorld(upper.set(-.31, .415, .175)).project(camera);
      model.localToWorld(lower.set(.31, .015, .175)).project(camera);
      element.style.setProperty('--radio-left', (1 + upper.x) * 50 + 'vw');
      element.style.top = (1 - upper.y) * 50 + '%';
      element.style.width = (lower.x - upper.x) * 50 + '%';
      element.style.height = (upper.y - lower.y) * 50 + '%';
      const current = radio.track;
      if (current === track) return;
      track = current;
      lines[0].textContent = track ? track.title + ' · ' + track.performer : 'Waiting for a track';
      lines[1].textContent = track ? track.titleZh + ' · ' + track.performerZh : '等待曲目';
    },
  };
}
