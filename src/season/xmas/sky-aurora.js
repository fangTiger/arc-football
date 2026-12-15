import { AdditiveBlending, Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { AURORA_MS } from './sky-state.js';

// 北方海面的垂直帘带。将褶皱和柔光都放进同一个网格。
export const AURORA_LABEL = new Vector3(-480, 470, -2140);

const vertexShader = `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    float x = uv.x;
    vec3 p = position;
    p.z += 255.0 * sin(13.0*x + uTime*.22) + 135.0 * sin(29.0*x - uTime*.16);
    p.y += 56.0 * sin(9.0*x + uTime*.16) + 29.0 * sin(24.0*x + uTime*.25);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uMint;
  uniform vec3 uLilac;
  varying vec2 vUv;
  void main() {
    float x = vUv.x;
    float floorY = .18 + .07*sin(x*19.0 + uTime*.28) + .05*sin(x*42.0 - uTime*.20);
    float y = vUv.y - floorY;
    float veil = smoothstep(-.035, .025, y) * exp(-4.6*max(y, 0.0));
    float cap = 1.0 - smoothstep(.63, .93, vUv.y);
    float width = smoothstep(.015, .18, x) * (1.0 - smoothstep(.80, .99, x));
    float ribs = .72 + .16*sin(282.0*x + sin(39.0*x)*2.1 + y*8.0)
                     + .10*sin(620.0*x + uTime*.40 + y*15.0);
    float surge = .74 + .18*sin(29.0*x - uTime*.5) + .08*sin(69.0*x + uTime*.13);
    float purple = clamp(smoothstep(.04, .34, y) + .19*sin(22.0*x - uTime*.26), .0, 1.0);
    vec3 tint = mix(uMint, uLilac, purple);
    float softEdge = exp(-abs(y)*23.0);
    gl_FragColor = vec4(tint, uOpacity * width * cap * (.76*veil*ribs*surge + .10*softEdge));
    #include <colorspace_fragment>
  }
`;

export function createAurora() {
  const geometry = new PlaneGeometry(4300, 560, 144, 1);
  const material = new ShaderMaterial({
    vertexShader, fragmentShader, side: DoubleSide,
    transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
    uniforms: {
      uTime: { value: 0 }, uOpacity: { value: 0 },
      uMint: { value: new Color('#5cf2b0') }, uLilac: { value: new Color('#b69cff') },
    },
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'xmas-aurora';
  mesh.position.set(-500, 415, -2300);
  return {
    mesh,
    update(frame, reduced) {
      material.uniforms.uOpacity.value = frame.opacity;
      material.uniforms.uTime.value = reduced ? 0 : (AURORA_MS - frame.remainingMs) / 1000;
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}
