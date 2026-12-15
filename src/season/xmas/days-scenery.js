import * as THREE from 'three';
import { rng } from '../../world/kit.js';
import { snowCover } from '../../world/snow-cover.js';
import { dayCopy, dayNode } from './tracker.js';

export function createDaysScenery(scene, world, hud, tree) {
  const root = new THREE.Group();
  root.name = 'xmas-days-scenery';
  scene.add(root);
  const random = rng(371);
  const resources = [];
  const own = resource => { resources.push(resource); return resource; };
  const matte = color => own(new THREE.MeshStandardMaterial({ color, roughness: .79, emissive: color, emissiveIntensity: .16 }));
  const box = own(new THREE.BoxGeometry(1, 1, 1));
  const red = matte('#743842'), green = matte('#315947'), ribbon = matte('#c4a177');
  const council = world.places.council;
  const thanks = new THREE.Group();
  thanks.name = 'xmas-thanks-boxes';
  thanks.position.copy(council.group.position);
  thanks.position.z += 24;
  root.add(thanks);
  for (let i = 0; i < 7; i++) {
    const size = 1.55 + random() * 1.1, gift = new THREE.Group();
    gift.position.set((i - 3) * 3.3, 1.73 + size * .5, random() * 2.5);
    gift.rotation.y = random() * .45 - .24;
    thanks.add(gift);
    const wrap = new THREE.Mesh(box, i % 2 ? red : green);
    const tie = new THREE.Mesh(box, ribbon);
    wrap.scale.set(size, size, size);
    tie.scale.set(size + .04, size + .05, size * .16);
    gift.add(wrap, tie);
  }
  const tag = dayNode('button', 'city-pin xmas-boxing-label');
  const card = dayNode('aside', 'city-glass xmas-thanks-card');
  const heading = dayNode('h3'), description = dayNode('p');
  card.append(heading, description);
  const detach = hud.attachSeasonLabel({ id: 'xmas-boxing', focusPlace: 'council', el: tag, card,
    point: thanks.position.clone().add(new THREE.Vector3(0, 8, 1)), visible: () => thanks.visible,
    onLocalize() { tag.textContent = heading.textContent = dayCopy('给守夜人的感谢箱', 'Thank you, night shift'); },
  });
  let open = false;
  tag.onclick = () => { open = !open; card.hidden = !open; };
  tag.onkeydown = event => { if (event.key === 'Escape' && open) { open = false; card.hidden = true; event.stopPropagation(); } };

  const flecks = own(new THREE.PlaneGeometry(.84, .49).rotateX(-Math.PI / 2));
  const fleckMaterial = own(new THREE.MeshBasicMaterial({ color: 'white', side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const count = 530, confetti = own(new THREE.InstancedMesh(flecks, fleckMaterial, count));
  confetti.name = 'xmas-new-year-confetti';
  root.add(confetti);
  const colors = ['#bf9971', '#687e9e', '#a86274', '#e4c592'];
  const dummy = new THREE.Object3D();
  const spots = ['stadium', 'clock', 'mint', 'bazaar', 'post', 'council'].map(id => world.places[id]);
  for (let i = 0; i < count; i++) {
    const site = spots[i % spots.length];
    const angle = random() * Math.PI * 2, radius = 14 + random() * 52;
    const roof = i % 9 === 0 && site.id !== 'stadium' && site.id !== 'clock';
    dummy.position.copy(site.group.position);
    dummy.position.x += roof ? (random() - .5) * 13 : Math.cos(angle) * (site.id === 'stadium' ? 140 + radius : radius);
    dummy.position.z += roof ? (random() - .5) * 13 : Math.sin(angle) * radius;
    dummy.position.y += roof ? (site.hub.y ?? 20) + .5 : .73;
    dummy.rotation.y = angle;
    dummy.scale.setScalar(.9 + random() * 1.3);
    dummy.updateMatrix();
    confetti.setColorAt(i, new THREE.Color(colors[i % 4]));
    confetti.setMatrixAt(i, dummy.matrix);
  }
  confetti.computeBoundingSphere();

  const tracks = own(new THREE.RingGeometry(.16, .33, 12).rotateX(-Math.PI / 2));
  const trail = own(new THREE.InstancedMesh(tracks, matte('#9ca9ba'), 80));
  trail.name = 'xmas-sleigh-tracks';
  root.add(trail);
  trail.count = 0;
  return {
    update(moment, blocks, flights) {
      thanks.visible = moment.twelve > 0;
      card.hidden = !thanks.visible || !open || tag.hidden;
      if (thanks.visible) description.textContent = blocks === undefined ? dayCopy('正在核实圣诞日出块数…', 'Checking Christmas Day block count…')
        : blocks === null ? dayCopy('暂无可核实的圣诞日出块数。', 'Christmas Day block count is unavailable.')
          : dayCopy(`圣诞日，Arc 共出块 ${blocks.toLocaleString('zh')} 个。向守夜人致谢。`,
            `On Christmas Day, Arc produced ${blocks.toLocaleString('en')} blocks. Thank you, night shift.`);
      confetti.visible = moment.newYear;
      fleckMaterial.opacity = .25 + .58 * snowCover.value;
      trail.visible = moment.morning;
      const marked = Math.min(20, flights) * 4;
      if (trail.visible && trail.count !== marked) {
        trail.count = marked;
        for (let i = 0; i < marked; i++) {
          const j = Math.floor(i / 4), angle = j * 2.3999;
          dummy.position.set(tree.target.x + Math.sin(angle) * (30 + j), .51, tree.target.z + Math.cos(angle) * (30 + j));
          dummy.position.x += (i % 2 ? 1 : -1) * 1.2;
          dummy.position.z += i % 4 >= 2 ? 2.5 : 0;
          dummy.rotation.y = angle;
          dummy.scale.set(1, 1, 4);
          dummy.updateMatrix();
          trail.setMatrixAt(i, dummy.matrix);
        }
        trail.instanceMatrix.needsUpdate = true;
        trail.computeBoundingSphere();
      }
    },
    dispose() {
      detach();
      root.removeFromParent();
      for (const resource of resources) resource.dispose();
    },
  };
}
