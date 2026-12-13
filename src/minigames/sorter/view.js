import { Box3, MathUtils, Matrix4, OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';

const { lerp } = MathUtils;

export function placeArrow(kind, target, player, width, height) {
  const dx = (target.left - player.left) / 100, dy = (target.top - player.top) / 100;
  if ((!dx && !dy) || !width || !height) return null;
  const x = player.left / 100, y = player.top / 100;
  const edgeArrow = kind === 'threat' || kind === 'gold';
  const side = edgeArrow ? Math.min(.25, (kind === 'threat' ? 100 : 52) / width) : .07;
  const top = edgeArrow ? 20 / height : .22, bottom = edgeArrow ? 20 / height : .14;
  const edgeX = dx > 0 ? (1 - side - x) / dx : dx < 0 ? (side - x) / dx : Infinity;
  const edgeY = dy > 0 ? (1 - bottom - y) / dy : dy < 0 ? (top - y) / dy : Infinity;
  const edge = Math.min(edgeX, edgeY);
  // 实时箭头沿视线贴边；投递箭头停在可见邮筒近侧约 10% 画面处，避开邮筒名牌。
  const scale = edgeArrow ? edge : Math.min(Math.max(0, 1 - .1 / Math.max(Math.abs(dx), Math.abs(dy))), edge);
  return { x: x + dx * scale, y: y + dy * scale, angle: Math.atan2(dy * height, dx * width) };
}

// 在同一帧的实例变换下投影几何包围盒，车辆升级和信封缩放都会计入。
export function createBoundsProjector(camera) {
  const clip = new Matrix4(), matrix = new Matrix4();
  const bounds = new Box3(), part = new Box3();
  return {
    reset() {
      bounds.makeEmpty();
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    },
    include(mesh, index) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      mesh.getMatrixAt(index, matrix);
      matrix.premultiply(mesh.matrixWorld).premultiply(clip);
      bounds.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(matrix));
    },
    pixels(width, height) {
      return { left: (1 + bounds.min.x) * width / 2, right: (1 + bounds.max.x) * width / 2,
        top: (1 - bounds.max.y) * height / 2, bottom: (1 - bounds.min.y) * height / 2 };
    },
  };
}

export function layoutFeedback({ width, height, hudBottom, hud, train, ranking, banner, delivery }) {
  const gap = 8, hudFloor = hudBottom + gap;
  const occupied = [train, ranking, hud].filter(Boolean);
  function place(size, preferred, minTop, maxTop) {
    const crowded = train.obstacles?.length && [...occupied, ...train.obstacles];
    return (crowded && findGap(size, preferred, minTop, maxTop, crowded)) ||
      findGap(size, preferred, minTop, maxTop, occupied);
  }
  function findGap(size, preferred, minTop, maxTop, obstacles) {
    if (!size || maxTop < minTop) return null;
    const first = Math.max(minTop, Math.min(maxTop, preferred));
    const tops = [first, ...obstacles.flatMap(r => [r.top - size.height - gap, r.bottom + gap]), minTop];
    const lefts = [(width - size.width) / 2, ...obstacles.flatMap(r => [r.left - size.width - gap, r.right + gap])];
    // 先在中线上向上避让；车尾占满上方时，再试包围盒两侧。
    for (const left of lefts) {
      const right = left + size.width;
      if (left < gap || right > width - gap) continue;
      for (const top of tops) {
        const bottom = top + size.height;
        if (top < minTop || top > maxTop || bottom > height - gap) continue;
        if (obstacles.every(r => right + gap <= r.left || left >= r.right + gap ||
            bottom + gap <= r.top || top >= r.bottom + gap)) return { left, top, right, bottom };
      }
    }
    return null;
  }
  const half = (banner?.height || 0) / 2;
  const bannerMin = Math.max(hudFloor, height * .16 - half);
  const heading = place(banner, height * .18 - half, bannerMin, Math.max(bannerMin, height * .24 - half));
  if (heading) occupied.push(heading);
  const noticeHalf = (delivery?.height || 0) / 2;
  const noticeMin = Math.max(hudFloor, height * .16 - noticeHalf);
  let notices = place(delivery, height * .20 - noticeHalf, noticeMin, Math.max(noticeMin, height * .24 - noticeHalf));
  // 小屏无法在同一带并排放下两组文字时，弹字紧跟在横幅下方。
  if (!notices && heading && width < 650) {
    notices = place(delivery, heading.bottom + gap, hudFloor, heading.bottom + gap);
  }
  return { banner: heading, delivery: notices };
}

export function createStreetView() {
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 160);
  const hit = new Vector3(), pointer = new Vector2(), ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), 0);

  let aspect = 1;
  function zoom(overview) {
    const halfHeight = lerp(Math.max(12.4, 10 / aspect), Math.max(22.8, 42 / aspect), overview);
    if (camera.top === halfHeight && camera.right === halfHeight * aspect) return;
    camera.right = halfHeight * aspect;
    camera.left = -camera.right;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
  }

  function fit(width, height) {
    aspect = width / height;
    zoom(0);
  }

  function follow(a, b, t, overview = 0) {
    zoom(overview);
    // 前视取插值后的速度。固定步中停车、转向和冲刺，下一张画面都能连起来。
    const x = lerp(a.x, b.x, t) * .94 + lerp(a.vx, b.vx, t) * .22 + overview * 3.4;
    const z = lerp(a.z, b.z, t) * .94 + lerp(a.vz, b.vz, t) * .22 + 1.4 * (1 - overview);
    camera.position.set(x - 2, 30, z + 26);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
  }

  function project(x, z, y = 0) {
    hit.set(x, y, z).project(camera);
    return { left: (hit.x + 1) * 50, top: (1 - hit.y) * 50 };
  }

  function direction(ndcX, ndcY, player) {
    ray.setFromCamera(pointer.set(ndcX, ndcY), camera);
    if (!ray.ray.intersectPlane(ground, hit)) return null;
    const dx = hit.x - player.x, dz = hit.z - player.z;
    const distance = Math.hypot(dx, dz);
    return distance > .18 ? { x: dx / distance, z: dz / distance } : null;
  }

  return { fit, follow, project, direction, camera };
}

// 名牌按车号依次安放，位置冲突时上移一行；近车交错行驶也能读到两辆车的名字。
export function nameplateBottom(left, right, bottom, height, occupied) {
  let previous;
  do {
    previous = bottom;
    for (const r of occupied) {
      if (left < r.right + 4 && right > r.left - 4 && bottom > r.top - 4 && bottom - height < r.bottom + 4) {
        bottom = r.top - 4;
      }
    }
  } while (bottom !== previous);
  return bottom;
}
