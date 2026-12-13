import {
  AdditiveBlending, Color, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute,
  InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial,
} from 'three';

const CAPACITY = 70;
const LIFT_TINT = new Color('#9fd8ff');
const BOOST_TINT = new Color('#ffc24a');
const clamp = value => Math.min(1, Math.max(0, value));

function groundGlow() {
  const geometry = new PlaneGeometry(4.2, 6.4).rotateX(-Math.PI / 2);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTint: { value: LIFT_TINT.clone() }, uOpacity: { value: 0 } },
    vertexShader: `varying vec2 patchUv;
      void main() { patchUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 patchUv;
      uniform vec3 uTint;
      uniform float uOpacity;
      void main() {
        float radius = length(patchUv * 2. - 1.);
        // 对齐 Roadster 渐变的中心、0.35 处和边缘三个透明度停点。
        float halo = radius < .35 ? 1. - radius * (.55 / .35) : .45 - (radius - .35) * (.45 / .65);
        gl_FragColor = vec4(uTint, max(0., halo) * uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'roam-jet-ground-glow';
  mesh.renderOrder = 4;
  return mesh;
}

function dustRing() {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, size] of [['aCenter', 3], ['aParticle', 2]]) {
    geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(CAPACITY * size), size)
      .setUsage(DynamicDrawUsage));
  }
  // 首帧以透明实例预热材质，起飞时直接复用实例和缓冲。
  geometry.instanceCount = 1;
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aCenter;
      attribute vec2 aParticle;
      varying vec2 vBillboard;
      varying float vOpacity;
      void main() {
        vBillboard = position.xy * 2.;
        vOpacity = aParticle.y;
        vec4 center = modelViewMatrix * vec4(aCenter, 1.);
        center.xy += position.xy * aParticle.x;
        gl_Position = projectionMatrix * center;
      }`,
    fragmentShader: `varying vec2 vBillboard;
      varying float vOpacity;
      void main() {
        float radial = max(0., 1. - length(vBillboard));
        gl_FragColor = vec4(vec3(150., 125., 95.) / 255., .55 * radial * vOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'roam-jet-ground-dust';
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  return mesh;
}

export function createJetGround({ scene, random = Math.random }) {
  const glow = groundGlow(), ring = dustRing();
  scene.add(glow, ring);
  const { uOpacity, uTint } = glow.material.uniforms;
  const centers = ring.geometry.getAttribute('aCenter');
  const visual = ring.geometry.getAttribute('aParticle');
  const pool = Array.from({ length: CAPACITY }, () => ({ ttl: 0 }));
  let active = 0, accumulator = 0, cursor = 0, elapsed = 0, glowWarmed = false, ringWarmed = false;
  glow.onBeforeRender = () => { glowWarmed = true; };
  ring.onBeforeRender = () => { ringWarmed = true; };

  function emit([x, z], height, heading, power) {
    const particle = pool[cursor++ % CAPACITY];
    const angle = random() * Math.PI * 2, speed = 6 + random() * 6;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const sin = Math.sin(heading), cos = Math.cos(heading);
    particle.x = x + dx * 1.2 * cos + dz * 1.8 * sin;
    particle.y = height + .2;
    particle.z = z - dx * 1.2 * sin + dz * 1.8 * cos;
    particle.vx = (dx * cos + dz * sin) * speed;
    particle.vy = .3 + random() * .6;
    particle.vz = (-dx * sin + dz * cos) * speed;
    particle.age = 0;
    particle.ttl = .9 + random() * .8;
    particle.power = power;
  }

  function update(dt, { point, height, altitude = 0, heading = 0, lift = 0,
    touchdown = false, impact = 0, landing = 0, boost = 0, time }) {
    elapsed += dt;
    const above = Math.max(0, altitude), lifting = clamp(lift);
    const dust = lifting * Math.max(0, 1 - above / 7);
    const strike = touchdown ? clamp(impact / 3) : 0;
    const cool = lifting * Math.max(0, 1 - above / 5) * (.75 + .25 * Math.sin((time ?? elapsed) * 70));
    const warm = clamp(boost) * Math.max(0, 1 - above / 8) * .66;
    uOpacity.value = Math.max(cool, warm);
    glow.visible = !glowWarmed || uOpacity.value > 0;
    if (glow.visible) {
      // 在原有地面光斑上混入车尾暖光，沿车身纵轴将光斑延向尾部。
      const mix = warm > 0 ? warm / (warm + cool * .4) : 0;
      uTint.value.copy(LIFT_TINT).lerp(BOOST_TINT, mix);
      const offset = 3.2 * mix;
      glow.position.set(point[0] - Math.sin(heading) * offset, height + .03, point[1] - Math.cos(heading) * offset);
      glow.rotation.y = heading;
      glow.scale.set(1 + .3 * mix, 1, 1 + .45 * mix);
    }

    accumulator += dust * 70 * dt + 28 * strike;
    const emitCount = Math.floor(accumulator);
    accumulator -= emitCount;
    const power = Math.max(dust, clamp(landing), strike);
    for (let i = 0; i < Math.min(CAPACITY, emitCount); i++) emit(point, height, heading, power);
    if (emitCount === 0 && active === 0) return;
    active = 0;
    for (const particle of pool) {
      if (!particle.ttl) continue;
      particle.age += dt;
      const life = particle.age / particle.ttl;
      if (life >= 1) { particle.ttl = 0; continue; }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      centers.setXYZ(active, particle.x, particle.y, particle.z);
      visual.setXY(active, .5 + life * 3.2, (1 - life) ** 2 * .32 * particle.power);
      active++;
    }
    centers.needsUpdate = visual.needsUpdate = true;
    ring.geometry.instanceCount = active;
    ring.visible = active > 0;
  }

  return {
    update,
    reset() {
      for (const particle of pool) particle.ttl = 0;
      active = accumulator = cursor = 0;
      uOpacity.value = 0;
      glow.visible = !glowWarmed;
      ring.geometry.instanceCount = ringWarmed ? 0 : 1;
      visual.setXY(0, 0, 0);
      visual.needsUpdate = true;
      ring.visible = !ringWarmed;
    },
    snapshot() { return { opacity: uOpacity.value, particles: active }; },
    dispose() {
      for (const mesh of [glow, ring]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
