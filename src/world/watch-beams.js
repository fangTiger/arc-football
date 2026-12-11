import { AdditiveBlending, Color, CylinderGeometry, Mesh, ShaderMaterial } from 'three';

const duration = 2800;
export function createWatchBeams(scene, camera, places, reduced) {
  const height = 180;
  const geometry = new CylinderGeometry(2, 11, height, 12, 1, true);
  const active = new Map(), pool = [];
  function create() {
    const material = new ShaderMaterial({
      uniforms: { opacity: { value: 0 }, tint: { value: new Color('#ffd18a') } },
      vertexShader: `
        varying float height;
        void main() {
          height = uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        uniform float opacity;
        uniform vec3 tint;
        varying float height;
        void main() {
          float glow = smoothstep(0., .10, height) * (1. - smoothstep(.22, 1., height));
          gl_FragColor = vec4(tint, glow * opacity);
        }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    });
    const mesh = new Mesh(geometry, material);
    scene.add(mesh);
    return mesh;
  }
  function remove(id, mesh) {
    mesh.visible = false;
    active.delete(id);
    pool.push(mesh);
  }
  return {
    show(id, now) {
      const place = places[id];
      if (!place) return;
      if (!active.has(id) && active.size >= 4) remove(...active.entries().next().value);
      const mesh = active.get(id) ?? pool.pop() ?? create();
      mesh.position.copy(place.at);
      mesh.position.y += 65;
      mesh.userData.at = now;
      mesh.visible = true;
      active.set(id, mesh);
    },
    update(now) {
      for (const [id, mesh] of active) {
        const age = now - mesh.userData.at;
        if (age >= duration) { remove(id, mesh); continue; }
        const { at } = places[id];
        // 近景收窄光柱并降低亮度，避免盖过建筑立面。
        const distance = camera.position.distanceTo(at);
        const scale = Math.min(1, Math.max(.32, distance / 700));
        const reach = Math.max(1, Math.min(2.15, distance / 1100));
        const rise = reduced ? 1 : Math.min(1, .2 + age / 350);
        mesh.scale.set(.5 + .5 * scale, rise * scale * reach, .5 + .5 * scale);
        mesh.position.y = at.y - 9 + height * mesh.scale.y / 2;
        const intensity = .22 + .46 * scale;
        mesh.material.uniforms.opacity.value = intensity * (reduced ? 1 : Math.min(1, (duration - age) / 750));
      }
    },
    clear() { for (const [id, mesh] of active) remove(id, mesh); },
    dispose() {
      this.clear();
      for (const mesh of pool) { scene.remove(mesh); mesh.material.dispose(); }
      geometry.dispose();
    },
  };
}
