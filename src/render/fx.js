// 进球彩纸：实例化小纸片，CPU 简单物理（重力 + 空气阻力 + 翻转）
import * as THREE from 'three';

export function createConfetti(scene, n = 360) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.28, 0.18), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.25 }), n);
  mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);
  const P = Array.from({ length: n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  let t = 0;
  return {
    burst(x, color) {
      t = 3.5; mesh.count = n;
      for (let i = 0; i < n; i++) {
        const k = P[i]; k.p.set(x + (Math.random() - 0.5) * 6, 3 + Math.random() * 3, (Math.random() - 0.5) * 10);
        k.v.set(-Math.sign(x) * (2 + Math.random() * 8), 6 + Math.random() * 9, (Math.random() - 0.5) * 12);
        k.w.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
        c.set(i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? color : '#ffe066'); mesh.setColorAt(i, c);
      }
      mesh.instanceColor.needsUpdate = true;
    },
    update(dt) {
      if (t <= 0) { mesh.count = 0; return; }
      t -= dt;
      for (let i = 0; i < n; i++) {
        const k = P[i]; k.v.y -= 9.8 * dt; k.v.multiplyScalar(1 - dt * 1.6); k.p.addScaledVector(k.v, dt);
        if (k.p.y < 0.05) { k.p.y = 0.05; k.v.set(0, 0, 0); }
        k.r.x += k.w.x * dt; k.r.y += k.w.y * dt; k.r.z += k.w.z * dt;
        mesh.setMatrixAt(i, m4.compose(k.p, q.setFromEuler(k.r), one));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
