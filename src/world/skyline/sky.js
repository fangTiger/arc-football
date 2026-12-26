// 夜空：深蓝天顶、暖色地平线光带、被城市从下方照亮的云层，以及云后的月亮。水面反射也用同一函数。
export const MOON = [-.62, .30, -.725];
export const SKY_GLSL = `
  float airHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float airNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(airHash(i), airHash(i + vec2(1., 0.)), f.x), mix(airHash(i + vec2(0., 1.)), airHash(i + 1.), f.x), f.y); }
  float airClouds(vec2 p) {
    float sum = 0., amp = .5;
    for (int i = 0; i < 5; i++) { sum += amp * airNoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; amp *= .5; }
    return sum;
  }
  /** 无云的天色，供水面和空气使用。 */
  vec3 nightBase(vec3 d) {
    float h = max(d.y, 0.);
    vec3 c = mix(vec3(.030, .046, .088), vec3(.0045, .0085, .024), smoothstep(0., .55, pow(h, .7)));
    // 城市光污染：贴着地平线一条橙色光带，对岸方向更亮
    float side = .55 + .45 * smoothstep(-.4, 1., dot(normalize(d.xz + 1e-5), vec2(-.2, -.98)));
    c += vec3(.098, .046, .020) * exp(-h / .055) * side + vec3(.034, .022, .027) * exp(-h / .16) * side;
    vec3 moonAt = normalize(vec3(${MOON.join(', ')}));
    float m = dot(d, moonAt);
    return c + vec3(.16, .20, .30) * (pow(max(m, 0.), 420.) * .5 + pow(max(m, 0.), 26.) * .13);
  }
  vec3 nightSky(vec3 d, float t) {
    float h = max(d.y, 0.), side = .55 + .45 * smoothstep(-.4, 1., dot(normalize(d.xz + 1e-5), vec2(-.2, -.98)));
    vec3 c = nightBase(d), moonAt = normalize(vec3(${MOON.join(', ')}));
    float m = dot(d, moonAt);
    if (h > .004) {
      vec2 p = d.xz / (h + .07) * .62 + vec2(.006, .0022) * t;
      float body = airClouds(p), cover = smoothstep(.44, .74, body) * smoothstep(.004, .05, h);
      float thick = smoothstep(.5, .9, airClouds(p + normalize(moonAt.xz) * .11));
      vec3 under = mix(vec3(.20, .098, .048), vec3(.040, .042, .062), smoothstep(.02, .30, h)) * side;
      vec3 silver = vec3(.11, .14, .20) * (.22 + pow(max(m, 0.), 8.) * 1.9) * (1. - thick * .75);
      c = mix(c, under * (.55 + .7 * body) + silver, cover * .86);
    }
    return c;
  }
  vec3 moonDisc(vec3 d) {
    float disc = smoothstep(.99982, .99990, dot(d, normalize(vec3(${MOON.join(', ')}))));
    return vec3(1.5, 1.42, 1.22) * disc * (.72 + .28 * airNoise(d.xy * 420.));
  }
`;
