import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { canvasTexture } from '../../venue/scene-kit.js';
import { CAR_COLORS } from './palette.js';
import { nameplateBottom } from './view.js';

const HEIGHT = 24;
const TEXEL_SCALE = 2;

// 每辆车复用一块画布；名次或标记发生变化时才上传纹理。
function makePlate(scene, id) {
  const { texture, redraw } = canvasTexture(768, HEIGHT * TEXEL_SCALE);
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false,
    depthTest: false, toneMapped: false });
  const sprite = new Mesh(new PlaneGeometry(1, 1).translate(0, .5, 0), material);
  sprite.renderOrder = 8;
  scene.add(sprite);
  let key, width;
  function paint(name, rank, danger, grudge) {
    const next = [name, rank, danger, grudge].join('/');
    if (next === key) return width;
    key = next;
    redraw((g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.font = '650 28px system-ui,"PingFang SC",sans-serif';
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      const label = '#' + rank + '  ' + name;
      const textWidth = s => Math.ceil(g.measureText(s).width / TEXEL_SCALE) * TEXEL_SCALE;
      const nameWidth = textWidth(label) + 22;
      const stamps = [danger, grudge].filter(Boolean);
      const stampWidths = stamps.map(s => textWidth(s) + 16);
      width = nameWidth + stampWidths.reduce((a, b) => a + b, 0);
      g.fillStyle = '#0b1925'; g.fillRect(0, 0, nameWidth, h);
      g.fillStyle = CAR_COLORS[id]; g.fillRect(0, 0, 4, h);
      g.fillStyle = '#ffffff'; g.fillText(label, 11, h / 2);
      let x = nameWidth;
      stamps.forEach((s, i) => {
        g.fillStyle = s === danger ? '#a52b40' : '#88411d'; g.fillRect(x, 0, stampWidths[i], h);
        g.fillStyle = '#ffffff'; g.fillText(s, x + 8, h / 2);
        x += stampWidths[i];
      });
      texture.repeat.x = width / w;
    });
    return width;
  }
  return { sprite, paint };
}

export function createNameplates(scene, view, labels) {
  const plates = new Map(), occupied = [], up = new Vector3(), across = new Vector3();
  return {
    begin() {
      occupied.length = 0;
      for (const { sprite } of plates.values()) sprite.visible = false;
      up.setFromMatrixColumn(view.camera.matrixWorld, 1);
      across.setFromMatrixColumn(view.camera.matrixWorld, 0);
    },
    draw(car, x, z, ranking, grudge, width, height) {
      if (car.eliminated) return;
      const elevation = car.stun > 0 ? 4.25 : car.id ? 2.46 : 2.95;
      const point = view.project(x, z, elevation);
      if (point.left < -2 || point.left > 102 || point.top < -3 || point.top > 103) return;
      if (!plates.has(car.id)) plates.set(car.id, makePlate(scene, car.id));
      const { sprite, paint } = plates.get(car.id);
      const rank = ranking.indexOf(car.id) + 1;
      const size = paint(labels.courierName(car.name), rank, ranking.length > 1 && rank === ranking.length && labels.danger,
        grudge && labels.grudge) / TEXEL_SCALE;
      const center = point.left * width / 100, anchor = point.top * height / 100;
      // 贴图按两倍像素绘字，落在整像素边界，移动中的小号中英文字都能保持清楚。
      const left = Math.round(center - size / 2), right = left + size;
      const bottom = nameplateBottom(left, right, Math.round(anchor), HEIGHT, occupied);
      const bounds = { left, right, top: bottom - HEIGHT, bottom };
      occupied.push(bounds);
      const scale = view.camera.top * 2 / height;
      sprite.position.set(x, elevation, z).addScaledVector(up, (anchor - bottom) * scale)
        .addScaledVector(across, (left + size / 2 - center) * scale);
      sprite.quaternion.copy(view.camera.quaternion);
      sprite.scale.set(size * scale, HEIGHT * scale, 1);
      sprite.visible = true;
      return bounds;
    },
  };
}
