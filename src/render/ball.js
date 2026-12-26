// 球：拼块贴图 + 面向镜头的发光拖尾（颜色按动作、宽度按金额）+ 落点光环
import * as THREE from 'three';
import { canvas } from './textures.js';

const N = 40; // 拖尾采样点数
const LIFE = 0.45; // 拖尾只保留最近 0.45 秒（与帧率无关）

function ballTexture() {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#f4f5f7'; g.fillRect(0, 0, 512, 256);
  // 弧形三叉拼块，极区收窄以补偿球面投影拉伸。
  for (let row = 0; row < 4; row++) for (let col = -1; col < 7; col++) {
    const y = 30 + row * 65, x = col * 86 + (row % 2) * 43, narrow = Math.max(.28, Math.sin(y / 256 * Math.PI));
    g.save(); g.translate(x, y); g.scale(narrow, 1); g.rotate(row * .7);
    for (let arm = 0; arm < 3; arm++) {
      g.save(); g.rotate(arm * Math.PI * 2 / 3); g.fillStyle = arm === 0 ? '#2fb7a8' : '#1d2230';
      g.beginPath(); g.moveTo(-4, -3); g.bezierCurveTo(8, -12, 24, -15, 30, -5); g.quadraticCurveTo(12, -6, 4, 8); g.closePath(); g.fill(); g.restore();
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createBall(scene) {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.35, 32, 20), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.12 }));
  ball.castShadow = true; scene.add(ball);

  // 拖尾：每帧在 CPU 上重建 N×2 个顶点的条带
  const pts = Array.from({ length: N }, () => new THREE.Vector3()), ages = new Float32Array(N).fill(99);
  const posArr = new Float32Array(N * 2 * 3), aArr = new Float32Array(N * 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('alpha', new THREE.BufferAttribute(aArr, 1).setUsage(THREE.DynamicDrawUsage));
  const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx);
  const trailU = { color: { value: new THREE.Color('#ffffff') }, strength: { value: 0 } };
  const trail = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: trailU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute float alpha; varying float va; void main(){ va=alpha; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 color; uniform float strength; varying float va; void main(){ gl_FragColor=vec4(color*va*va*strength*2.2,1.); }',
  }));
  trail.frustumCulled = false; scene.add(trail);

  // 落点光环
  const mark = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.25, 48), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  mark.rotation.x = -Math.PI / 2; mark.position.y = 0.04; scene.add(mark);

  let width = 0.2, base = 1, primed = false;
  const side = new THREE.Vector3(), tan = new THREE.Vector3(), toCam = new THREE.Vector3();

  return {
    mesh: ball, trail,
    /** 新动作开始：设定拖尾颜色、宽度和落点 */
    style(color, amount, kind, target) {
      trailU.color.value.set(color); base = kind === 'shot' ? 1.6 : 1;
      width = kind === 'shot' ? 0.55 : Math.min(0.5, 0.08 + Math.log10(amount + 1) * 0.07);
      if (target) { mark.position.x = target.x; mark.position.z = target.z; mark.material.color.set(color); mark.material.opacity = 0.9; }
    },
    update(dt, p, vel, camera) {
      ball.position.set(p.x, p.y, p.z);
      const sp = Math.hypot(vel.x, vel.y, vel.z);
      ball.rotation.z -= vel.x * dt / 0.35; ball.rotation.x += vel.z * dt / 0.35;
      if (!primed) { pts.forEach((q) => q.copy(ball.position)); primed = true; }
      for (let i = 0; i < N; i++) ages[i] += dt;
      for (let i = N - 1; i > 0; i--) { pts[i].copy(pts[i - 1]); ages[i] = ages[i - 1]; } pts[0].copy(ball.position); ages[0] = 0;
      // 超过寿命的点收拢到最后一个有效点，避免低帧率时拖成横穿球场的折线
      let lastLive = 0; for (let i = 1; i < N; i++) { if (ages[i] <= LIFE) lastLive = i; else pts[i].copy(pts[lastLive]); }
      // 速度越快拖尾越亮；静止时淡出
      const tgt = sp > 6 ? base : 0;
      trailU.strength.value += (tgt - trailU.strength.value) * Math.min(1, dt * (tgt > 0 ? 10 : 3));
      camera.getWorldPosition(toCam);
      for (let i = 0; i < N; i++) {
        tan.subVectors(pts[Math.max(0, i - 1)], pts[Math.min(N - 1, i + 1)]);
        if (tan.lengthSq() < 1e-6) tan.set(1, 0, 0);
        side.subVectors(toCam, pts[i]).cross(tan).normalize();
        const f = Math.max(0, 1 - ages[i] / LIFE), w = width * (this.trailScale ?? 1) * f;
        posArr.set([pts[i].x + side.x * w, pts[i].y + side.y * w, pts[i].z + side.z * w, pts[i].x - side.x * w, pts[i].y - side.y * w, pts[i].z - side.z * w], i * 6);
        aArr[i * 2] = aArr[i * 2 + 1] = f;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.alpha.needsUpdate = true;
      mark.material.opacity = Math.max(0, mark.material.opacity - dt * 0.5);
      mark.scale.setScalar(1 + Math.sin(performance.now() / 120) * 0.08);
    },
  };
}
