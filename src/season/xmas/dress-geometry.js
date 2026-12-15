import * as THREE from 'three';

export const evergreen = '#284c3b';
export const pine = '#356047';
export const snow = '#a5b9ca';
export const cranberry = '#a53647';
export const timber = '#79523b';
export const warm = '#ffdda4';
export const christmasBulb = i => i % 13 === 5 ? '#e95762' : i % 13 === 10 ? '#83c9a2' : warm;

const factories = {
  box: () => new THREE.BoxGeometry(),
  cone: () => new THREE.ConeGeometry(1, 1, 12),
  round: () => new THREE.IcosahedronGeometry(1, 1),
  ring: () => new THREE.TorusGeometry(1, .23, 5, 20),
  smallRing: () => new THREE.TorusGeometry(1, .23, 4, 12),
  sprig: () => new THREE.IcosahedronGeometry(1, 0),
  tube: () => new THREE.CylinderGeometry(1, 1, 1, 10),
};
const vertical = new THREE.Vector3(0, 1, 0);
const identity = new THREE.Quaternion();

export function dressSolids() {
  const shapes = new Map();
  const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), euler = new THREE.Euler();
  const vector = new THREE.Vector3(), scale = new THREE.Vector3();
  function piece(kind, point, size, tint, yaw = 0, tilt = 0, onMount) {
    quaternion.setFromEuler(euler.set(0, yaw, tilt, 'YXZ'));
    matrix.compose(vector.fromArray(point), quaternion, scale.fromArray(size));
    save(kind, tint, onMount);
  }
  function save(kind, tint, onMount) {
    if (!shapes.has(kind)) shapes.set(kind, []);
    shapes.get(kind).push([matrix.clone(), tint, onMount]);
  }
  return {
    piece,
    beam(a, b, width, tint, kind = 'box') {
      const start = new THREE.Vector3().fromArray(a), end = new THREE.Vector3().fromArray(b);
      vector.subVectors(end, start);
      const length = vector.length();
      quaternion.setFromUnitVectors(vertical, vector.normalize());
      matrix.compose(start.lerp(end, .5), quaternion, scale.set(width, length, width));
      save(kind, tint);
    },
    mount(root) {
      const material = new THREE.MeshBasicMaterial({ color: '#fff' }), tint = new THREE.Color();
      for (const [kind, placements] of shapes) {
        const mesh = new THREE.InstancedMesh(factories[kind](), material, placements.length);
        for (const [index, [transform, color, onMount]] of placements.entries()) {
          mesh.setMatrixAt(index, transform);
          mesh.setColorAt(index, tint.set(color));
          onMount?.(mesh, index, transform);
        }
        root.add(mesh);
      }
    },
  };
}

export function wreath(solids, glow, at, radius, yaw = 0, bow = true) {
  solids.piece(radius < 1 ? 'smallRing' : 'ring', at(0, 0, 0), [radius, radius, radius], evergreen, yaw);
  const sprigs = radius < 1 ? 5 : 14;
  for (let i = 0; i < sprigs; i++) {
    const a = i * Math.PI * 2 / sprigs, r = radius * (i % 2 ? .98 : 1.04);
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    solids.piece('sprig', at(x, y, radius * .13), [radius * .27, radius * .15, radius * .16],
      i % 2 ? evergreen : pine, yaw, a + .6);
    if (i % 3 === 0) glow(at(x, y, radius * .31), radius * .095, warm, 0);
  }
  if (!bow) return;
  for (const side of [-1, 1]) {
    solids.piece('round', at(side * radius * .35, -radius * .91, radius * .28),
      [radius * .39, radius * .22, radius * .11], cranberry, yaw, side * .25);
    solids.piece('box', at(side * radius * .21, -radius * 1.21, radius * .27),
      [radius * .17, radius * .52, radius * .10], cranberry, yaw, side * .31);
  }
  solids.piece('round', at(0, -radius * .92, radius * .38), Array(3).fill(radius * .17), '#c54956', yaw);
}

export function litPine(solids, glow, x, y, z, height) {
  solids.piece('tube', [x, y + height * .15, z], [.07 * height, .30 * height, .07 * height], timber);
  for (let tier = 0; tier < 3; tier++) {
    const center = y + height * (.33 + tier * .215), width = height * (.30 - tier * .066);
    const layer = height * (.46 - tier * .03);
    solids.piece('cone', [x, center, z], [width, layer, width], tier % 2 ? pine : evergreen);
    solids.piece('cone', [x, center + layer * .205, z], [width * .61, layer * .43, width * .61], snow);
    if (!glow) continue;
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6 + tier * .55 + x * .043;
      glow([x + Math.cos(angle) * width * .99, center - layer * (.34 + .06 * Math.sin(angle)), z + Math.sin(angle) * width * .99],
        height * .022, christmasBulb(i + tier * 3), i % 2 ? .4 : 0);
    }
  }
  if (glow) glow([x, y + height * 1.01, z], height * .037, warm, 0);
}

export function dressLights(rows, reading) {
  const centers = [], tints = [], sizes = [];
  const tint = new THREE.Color(), scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
  const origin = new THREE.Vector3(), resolution = new THREE.Vector2();
  for (const { point, size, color, threshold } of rows) {
    centers.push(...point);
    tints.push(...tint.set(color).toArray());
    sizes.push(size, threshold);
  }
  const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uReading: reading, uScale: { value: 850 } };
  function material(points) {
    return new THREE.ShaderMaterial({
      uniforms, fog: true, transparent: points, depthWrite: !points,
      blending: points ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `
        uniform vec2 uReading;
        uniform float uScale;
        attribute vec3 aTint;
        attribute vec2 aBulb;
        varying vec3 vTint;
        varying float vVisible;
        #include <fog_pars_vertex>
        void main() {
          vec4 p = vec4(position, 1.);
          #ifdef USE_INSTANCING
            p = instanceMatrix * p;
          #endif
          vec4 mvPosition = modelViewMatrix * p;
          vVisible = step(aBulb.y, uReading.y);
          vTint = aTint * uReading.x;
          ${points ? `
            float pixels = aBulb.x * uScale / max(1., -mvPosition.z);
            gl_PointSize = clamp(pixels * 3., 1.5, 9.);
            vTint *= clamp(pixels * 2., .24, 1.);
          ` : ''}
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        varying vec3 vTint;
        varying float vVisible;
        #include <fog_pars_fragment>
        void main() {
          if (vVisible < .5) discard;
          ${points ? `
            float radius = length(gl_PointCoord - .5) * 2.;
            float halo = exp(-radius * radius * 3.8) * (1. - smoothstep(.62, 1., radius));
            #ifdef FOG_EXP2
              halo *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
            #endif
            gl_FragColor = vec4(vTint * halo, 1.);
          ` : `
            gl_FragColor = vec4(vTint, 1.);
            #include <fog_fragment>
          `}
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }
  const nearGeometry = new THREE.OctahedronGeometry();
  nearGeometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(tints), 3));
  nearGeometry.setAttribute('aBulb', new THREE.InstancedBufferAttribute(new Float32Array(sizes), 2));
  const near = new THREE.InstancedMesh(nearGeometry, material(false), rows.length);
  rows.forEach(({ point, size }, index) => {
    near.setMatrixAt(index, matrix.compose(origin.fromArray(point), identity, scale.set(size, size * 1.34, size)));
  });
  const far = new THREE.Points(new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(centers, 3))
    .setAttribute('aTint', new THREE.Float32BufferAttribute(tints, 3))
    .setAttribute('aBulb', new THREE.Float32BufferAttribute(sizes, 2)), material(true));
  near.name = 'xmas-dress-bulbs-mesh';
  far.name = 'xmas-dress-bulbs-points';
  far.visible = false;
  far.onBeforeRender = (renderer, scene, camera) => {
    uniforms.uScale.value = camera.projectionMatrix.elements[5] * renderer.getDrawingBufferSize(resolution).y / 2;
  };
  return { near, far };
}
