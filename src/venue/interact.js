import * as THREE from 'three';

const CLICK_DISTANCE = 5;
const FEEDBACK_MS = 180;
const noPick = () => {};
const blockedHit = { blocked: true };

function visible(object) {
  for (let node = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

function markedRoot({ object }) {
  for (let node = object; node; node = node.parent) if (node.userData.pick) return node;
}

const rootOf = target => target?.root ?? target;
const same = (a, b) => rootOf(a) === rootOf(b) && a?.instanceId === b?.instanceId && a?.key === b?.key;

// 命中可以对应某个合批实例，也可以归到一个独立物件的根节点。
export function pickTarget(hit, value, root = hit.object, identity) {
  if (value == null) return;
  const key = typeof value === 'string' ? value : value.ref ? value.ref.tx + ':' + value.ref.logIndex
    : value.key ?? value.id ?? value.address ?? value.height;
  return { root, value, key: identity ?? key, hit, instanceId: root.isInstancedMesh ? hit.instanceId : undefined };
}

// 代理只参与射线拾取，材质关闭渲染以保留原有场景的视觉表现。
export function createFacilityHits(root, facilities, anchors = {}) {
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial({ visible: false });
  const values = new Map();
  for (const facility of facilities) {
    for (const [x, y, z, width, height, depth] of facility.bounds) {
      const box = new THREE.Mesh(geometry, material);
      box.position.set(x, y, z);
      box.scale.set(width, height, depth);
      (anchors[facility.key] ?? root).add(box);
      values.set(box, facility);
    }
  }
  return {
    targets: [...values.keys()],
    resolve(hit) {
      const facility = values.get(hit.object);
      if (facility) return { ...pickTarget(hit, facility), fallback: true, facility };
    },
    points(camera, canvas) {
      return Object.fromEntries(facilities.map(facility => [
        facility.key,
        [...values].filter(([, value]) => value === facility).map(([box]) => pickPoint(box, camera, canvas)),
      ]));
    },
    dispose() {
      for (const box of values.keys()) box.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createPicker({ canvas, camera, targets, blockers = [], facilityBlockers = [], ambientBlockers = new Map(), onSelect, resolve = markedRoot,
  isActive = () => true, onHover, dragCamera = false, label = () => 'Click for details' }) {
  const document = canvas.ownerDocument;
  const view = document.defaultView;
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
  const previousCursor = canvas.style.cursor;
  const events = new AbortController();
  const background = new Set(blockers);
  const facilityOccluders = new Set(facilityBlockers);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const glowMaterial = new THREE.MeshBasicMaterial({
    color: '#8deeff', transparent: true, opacity: .28, blending: THREE.AdditiveBlending,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    side: THREE.DoubleSide, toneMapped: false,
  });
  const dimMaterial = glowMaterial.clone();
  dimMaterial.opacity = .17;
  const hoverGlow = new THREE.Group(), selectionGlow = new THREE.Group();
  const ringGeometry = new THREE.RingGeometry(.85, 1, 40);
  const ringMaterial = glowMaterial.clone();
  const ring = new THREE.Mesh(ringGeometry, ringMaterial);
  ring.raycast = noPick;
  ring.renderOrder = 9;
  const instance = new THREE.Matrix4(), world = new THREE.Matrix4();
  const center = new THREE.Vector3(), size = new THREE.Vector3(), baseScale = new THREE.Vector3();
  const appliedScale = new THREE.Vector3();
  let tip, pointer, press, frame, hovered, selected, pulse, lastRay = -Infinity, dirty = false, occluded = false;

  function pick(event) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    ndc.set(2 * (event.clientX - left) / width - 1, 1 - 2 * (event.clientY - top) / height);
    if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) return;
    camera.updateWorldMatrix(true, false);
    ray.setFromCamera(ndc, camera);
    const candidates = [...targets(), ...blockers, ...facilityBlockers].filter(visible);
    for (const [object, count] of ambientBlockers) if (count && visible(object)) candidates.push(object);
    for (const object of candidates) {
      object.updateWorldMatrix(true, true);
      if (object.isInstancedMesh && object.instanceMatrix.usage === THREE.DynamicDrawUsage) object.computeBoundingSphere();
    }
    let fallback, facility, facilityOccluded = false;
    for (const hit of ray.intersectObjects(candidates, true)) {
      if (!visible(hit.object)) continue;
      const humanCount = ambientBlockers.get(hit.object);
      if (humanCount !== undefined) {
        if (hit.instanceId < humanCount) return fallback ?? facility ?? blockedHit;
        continue;
      }
      // 场所原有遮挡会终止搜索。专用遮挡只影响身后的补充设施。
      if (facilityOccluders.has(hit.object)) {
        facilityOccluded = true;
        continue;
      }
      const target = background.has(hit.object) ? blockedHit : resolve(hit);
      if (!target) continue;
      if (!target.fallback) return target.blocked ? fallback ?? facility ?? target : target;
      // 补充设施保留在已有动态物件与原有设施之后。
      if (!target.facility) fallback ??= target;
      else if (!facilityOccluded) facility ??= target;
    }
    return fallback ?? facility ?? (facilityOccluded ? blockedHit : undefined);
  }

  function paintHover(target) {
    if (!same(hovered, target)) onHover?.(target);
    if (target && canvas.style.cursor !== 'pointer') canvas.style.cursor = 'pointer';
    else if (!target && hovered) canvas.style.cursor = previousCursor;
    hovered = target;
    if (target && !tip) {
      tip = document.createElement('div');
      tip.className = 'venue-pick-tip';
      tip.style.pointerEvents = 'none';
      document.body.append(tip);
    }
    if (tip) {
      tip.hidden = !target;
      if (target) {
        const text = label(target);
        if (tip.textContent !== text) tip.textContent = text;
        tip.style.left = Math.max(4, Math.min(pointer.clientX + 14, (view.innerWidth ?? Infinity) - (tip.offsetWidth ?? 128) - 4)) + 'px';
        tip.style.top = Math.max(4, Math.min(pointer.clientY + 16, (view.innerHeight ?? Infinity) - (tip.offsetHeight ?? 28) - 4)) + 'px';
      }
    }
  }

  function paintGlow(glow, material, target) {
    const root = rootOf(target);
    if (!same(glow.userData.target, target ?? undefined)) {
      glow.userData.target = target ?? undefined;
      glow.removeFromParent();
      glow.clear();
      if (root) {
        // 合批物件只复制命中的实例，材质和原始实例矩阵保持独立。
        root.traverse(object => {
          if (!object.isMesh || (object.isInstancedMesh && target.instanceId == null)) return;
          const shell = new THREE.Mesh(object.geometry, material);
          shell.matrixAutoUpdate = false;
          shell.raycast = noPick;
          shell.renderOrder = 8;
          shell.userData.source = object;
          glow.add(shell);
        });
        let scene = root;
        while (scene.parent) scene = scene.parent;
        if (scene !== root) scene.add(glow);
      }
    }
    for (const shell of glow.children) {
      const object = shell.userData.source;
      shell.visible = visible(object) && (!object.isInstancedMesh || target.instanceId < object.count);
      if (!shell.visible) continue;
      object.updateWorldMatrix(true, false);
      shell.matrix.copy(object.matrixWorld);
      if (object.isInstancedMesh) {
        object.getMatrixAt(target.instanceId, instance);
        if (pulse && same(target, pulse.target)) instance.scale(size.setScalar(pulse.scale));
        shell.matrix.multiply(instance);
      }
      shell.matrixWorldNeedsUpdate = true;
    }
  }

  function paintFeedback() {
    paintGlow(hoverGlow, glowMaterial, hovered?.facility ? undefined : hovered);
    const target = selected ?? pulse?.target;
    // 槽位回收后，原详情仍可阅读，但高亮不能移到另一笔记录。
    const current = target?.hit ? same(target, resolve(target.hit)) : !!target;
    paintGlow(selectionGlow, dimMaterial, current && !same(target, hovered) ? target : undefined);
  }

  function finishPulse() {
    const root = rootOf(pulse?.target);
    if (pulse?.scaled && root.scale.equals(appliedScale)) root.scale.copy(baseScale);
    pulse = undefined;
    ring.removeFromParent();
  }

  function animate(now) {
    if (!pulse) return;
    if (pulse.target.hit && !same(pulse.target, resolve(pulse.target.hit))) { finishPulse(); return; }
    const age = Math.max(0, (now - pulse.start) / FEEDBACK_MS);
    if (age >= 1) { finishPulse(); return; }
    const { target } = pulse;
    const root = rootOf(target);
    pulse.scale = 1 + .12 * Math.sin(Math.PI * age);
    if (pulse.scaled) {
      if (!root.scale.equals(appliedScale)) baseScale.copy(root.scale);
      root.scale.copy(appliedScale.copy(baseScale).multiplyScalar(pulse.scale));
    }
    root.updateWorldMatrix(true, true);
    if (root.isInstancedMesh) {
      root.getMatrixAt(target.instanceId, instance);
      world.multiplyMatrices(root.matrixWorld, instance);
      root.geometry.computeBoundingBox();
      root.geometry.boundingBox.getCenter(center).applyMatrix4(world);
      // 包围尺寸在实例局部空间中取得，再换算为世界尺度。
      size.setFromMatrixScale(world);
      size.multiply(root.geometry.boundingBox.getSize(sourceSize));
    } else {
      bounds.setFromObject(root).getCenter(center);
      bounds.getSize(size);
    }
    ring.position.copy(center);
    ring.quaternion.copy(camera.quaternion);
    ring.scale.setScalar(Math.max(.15, size.length() * .36) * (1 + .65 * age));
    ringMaterial.opacity = .7 * (1 - age);
  }

  const bounds = new THREE.Box3(), sourceSize = new THREE.Vector3();
  const drag = dragCamera ? createLookDrag(camera) : null;
  function schedule() {
    if (frame == null) frame = view.requestAnimationFrame(update);
  }

  function update(now) {
    frame = undefined;
    if (!isActive()) {
      pointer = press = undefined;
      occluded = false;
      paintHover();
      finishPulse();
      paintGlow(hoverGlow, glowMaterial, undefined);
      paintGlow(selectionGlow, dimMaterial, undefined);
      if (selected) schedule();
      return;
    }
    if (pointer && (dirty || ((hovered || occluded) && now - lastRay >= 72))) {
      dirty = false;
      lastRay = now;
      const overCanvas = !document.elementFromPoint || document.elementFromPoint(pointer.clientX, pointer.clientY) === canvas;
      const target = overCanvas && !press?.dragged ? pick(pointer) : undefined;
      occluded = target === blockedHit;
      paintHover(target?.blocked ? undefined : target);
    }
    animate(now);
    paintFeedback();
    if (hovered || occluded || selected || pulse || press) schedule();
  }

  function moved(event) {
    if (press?.id === event.pointerId) {
      const samples = event.getCoalescedEvents?.() ?? [];
      press.dragged ||= [...samples, event].some(sample => Math.hypot(sample.clientX - press.x, sample.clientY - press.y) > CLICK_DISTANCE);
    }
  }

  function leave() {
    pointer = press = undefined;
    occluded = false;
    paintHover();
    paintFeedback();
  }

  const on = (type, handler) => canvas.addEventListener(type, handler, { signal: events.signal });
  on('pointermove', event => {
    moved(event);
    if (drag && press?.id === event.pointerId && press.dragged && isActive()) {
      drag.aim(event.clientX - press.x, event.clientY - press.y);
    }
    if (event.pointerType === 'touch' || !isActive()) return;
    pointer = event;
    dirty = true;
    schedule();
  });
  on('pointerleave', leave);
  on('pointerdown', event => {
    if (!isActive() || event.button !== 0 || event.isPrimary === false) return;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false };
    if (drag && canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
    schedule();
  });
  on('pointerup', event => {
    if (press?.id !== event.pointerId) return;
    moved(event);
    const { dragged } = press;
    press = undefined;
    if (dragged || !isActive()) return;
    const target = pick(event);
    if (!target || target.blocked) return;
    finishPulse();
    if (!reduced.matches && !target.facility) {
      const root = rootOf(target);
      pulse = { target, start: view.performance.now(), scaled: !root.isInstancedMesh, scale: 1 };
      baseScale.copy(root.scale);
      appliedScale.copy(root.scale);
      let scene = root;
      while (scene.parent) scene = scene.parent;
      if (scene !== root) scene.add(ring);
      animate(pulse.start);
      schedule();
    }
    if (onSelect(target) === true) setSelected(target);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) on(type, event => {
    if (press?.id === event.pointerId) { press = undefined; leave(); }
  });

  function setSelected(target) {
    selected = target;
    paintFeedback();
    if (target) schedule();
  }

  return {
    setSelected,
    beforeCameraUpdate: drag?.restore,
    afterCameraUpdate(dt) { drag?.apply(dt, isActive() && !!press?.dragged); },
    dispose() {
      events.abort();
      if (drag && press && canvas.hasPointerCapture?.(press.id)) canvas.releasePointerCapture(press.id);
      drag?.restore();
      if (frame != null) view.cancelAnimationFrame(frame);
      finishPulse();
      for (const glow of [hoverGlow, selectionGlow]) {
        glow.removeFromParent();
        glow.clear();
      }
      glowMaterial.dispose();
      dimMaterial.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
      paintHover();
      tip?.remove();
    },
  };
}

// 每帧从场所机位出发叠加拖动角度，松手后平滑回到原机位。
function createLookDrag(camera) {
  const base = new THREE.Quaternion(), applied = new THREE.Quaternion(), offset = new THREE.Quaternion();
  const rotation = new THREE.Euler(0, 0, 0, 'YXZ');
  let yaw = 0, pitch = 0, moved = false;
  const { clamp, damp } = THREE.MathUtils;
  return {
    aim(x, y) {
      yaw = clamp(-x * .0014, -.23, .23);
      pitch = clamp(-y * .0014, -.15, .15);
    },
    restore() {
      if (moved && camera.quaternion.equals(applied)) camera.quaternion.copy(base);
      moved = false;
    },
    apply(dt, dragging) {
      if (!dragging) {
        yaw = damp(yaw, 0, 8, dt);
        pitch = damp(pitch, 0, 8, dt);
      }
      if (Math.abs(yaw) + Math.abs(pitch) < .0001) return;
      base.copy(camera.quaternion);
      offset.setFromEuler(rotation.set(pitch, yaw, 0));
      camera.quaternion.copy(applied.copy(base).multiply(offset));
      moved = true;
    },
  };
}

// 将物件中心转换为页面坐标，供场所现有的调试读数使用。
export function pickPoint(object, camera, canvas) {
  if (!object || !canvas) return null;
  camera.updateWorldMatrix(true, false);
  const point = object.getWorldPosition(new THREE.Vector3()).project(camera);
  const { left, top, width, height } = canvas.getBoundingClientRect();
  return [left + (point.x + 1) * width / 2, top + (1 - point.y) * height / 2];
}
