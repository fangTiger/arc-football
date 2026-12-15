import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group,
  Mesh, PlaneGeometry, Points, ShaderMaterial,
} from 'three';

const flameVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const flameFragment = `
  uniform float time, heat, seed;
  uniform vec3 ivory, honey, orange, red;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float tongues(vec2 p, float phase) {
    float y = p.y;
    float h = 0.74 + 0.33 * noise(vec2(phase, time * 2.1 + seed));
    float curl = (noise(vec2(phase + y * 3.8, y * 7.0 - time * 3.7 + seed)) - 0.5) * (0.10 + y * 0.25);
    float width = (1.0 - smoothstep(0.12, 1.07, y / h)) * 0.23 + 0.01;
    float shredded = noise(vec2(p.x * 9.0 + phase, y * 11.0 - time * 4.2)) * 0.075;
    return (width - abs(p.x + curl) - shredded) * (1.0 - smoothstep(h * 0.8, h, y));
  }
  void main() {
    vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y / mix(0.23, 1.05, heat));
    float left = tongues(vec2((p.x + 0.39) * 0.95, p.y * 1.24), 3.4);
    float right = tongues(vec2((p.x - 0.41) * 0.85, p.y * 1.37), 16.2);
    float center = tongues(vec2(p.x * 0.78, p.y), 1.0);
    float body = max(max(center, left), right);
    float alpha = smoothstep(0.005, 0.07, body) * (1.0 - smoothstep(0.58, 1.0, p.y));
    float hot = clamp((body * 5.8) * (1.1 - p.y) * (0.72 + heat * 0.75), 0.0, 1.0);
    vec3 color = mix(red, orange, smoothstep(0.03, 0.29, hot));
    color = mix(color, honey, smoothstep(0.28, 0.71, hot));
    color = mix(color, ivory, smoothstep(0.70, 1.0, hot));
    gl_FragColor = vec4(color * (0.90 + 1.90 * hot), alpha * mix(0.48, 0.86, heat));
  }
`;

const sparkVertex = `
  uniform float time, pulse;
  varying float vAlpha, vHeat;
  void main() {
    float age = fract(time * position.y + position.z);
    float drift = sin(position.z * 19.7 + age * 5.0) * age;
    vec3 p = vec3(position.x * (0.26 + age * 0.25) + drift * 0.12,
      0.12 + age * (0.60 + pulse * 0.22),
      (position.z - 0.46) * 0.38 + drift * 0.12);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp((8.0 + pulse * 5.0) * (1.0 - age * 0.81) / -view.z, 1.0, 6.5);
    vAlpha = smoothstep(0.0, 0.06, age) * (1.0 - age) * (0.30 + pulse * 0.7);
    vHeat = 1.0 - age;
  }
`;

const sparkFragment = `
  varying float vAlpha, vHeat;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    vec3 color = mix(vec3(1.45, 0.10, 0.018), vec3(3.5, 1.46, 0.42), vHeat);
    gl_FragColor = vec4(color, (1.0 - smoothstep(0.10, 0.5, d)) * vAlpha);
  }
`;

// 三片带独立涡流的焰面从柴堆不同深度升起，火星沿各自轨迹上飘。
export function roomFlame(root) {
  const group = new Group();
  group.name = 'hearth-flame';
  group.position.set(-.51, .57, -2.30);
  root.add(group);
  const time = { value: 0 }, heat = { value: .64 }, pulse = { value: 0 };
  const panel = new PlaneGeometry(1.03, .80);
  panel.translate(0, .08, 0);
  const colors = {
    ivory: { value: new Color('#FFF3D6') }, honey: { value: new Color('#FFC36B') },
    orange: { value: new Color('#FF7A2E') }, red: { value: new Color('#9E2A10') },
  };
  for (const [i, [x, z, angle]] of [[0, .05, 0], [-.05, -.05, .91], [.07, -.01, -.92]].entries()) {
    const mat = new ShaderMaterial({
      uniforms: { time, heat, seed: { value: 8.37 * i }, ...colors },
      vertexShader: flameVertex, fragmentShader: flameFragment,
      side: DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
    });
    const mesh = new Mesh(panel, mat);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = angle;
    group.add(mesh);
  }

  const points = [];
  for (let i = 0; i < 24; i++) points.push(Math.sin(i * 2.77), .57 + (i % 7) * .069, i * .618034 % 1);
  const sparks = new Points(
    new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)),
    new ShaderMaterial({
      uniforms: { time, pulse }, vertexShader: sparkVertex, fragmentShader: sparkFragment,
      transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    }),
  );
  sparks.name = 'hearth-sparks';
  sparks.position.y = -.35;
  sparks.frustumCulled = false;
  group.add(sparks);
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  return (level, now, { banked, dim, morning, firePulse = 0 }) => {
    if (!reduced?.matches) time.value = now / 1000;
    heat.value = banked ? Math.min(level, .08) : morning ? level * .4 : dim ? level * .6 : level;
    pulse.value = firePulse;
    sparks.visible = !banked && !morning && !reduced?.matches;
  };
}
