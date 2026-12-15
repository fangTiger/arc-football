// 随城市材质首帧一起编译，节日和天气开关只改变数值。
export const snowCover = { value: 0 };
// 暂停地图时保留最近一次城市积雪，供同城体育场使用。
export const stadiumSnowCover = { value: 0 };
export const winterFrost = { value: 0 };
export const snowGLSL = `
  uniform float uSnow, uWinterFrost;
  float snowPatch(vec2 p) {
    return .72 + .17 * sin(p.x * .61 + sin(p.y * .34)) + .11 * sin(p.y * .87 + p.x * .24);
  }
  vec3 snowTint(vec3 lamp) {
    return vec3(.19, .25, .35) + min(lamp, vec3(.62)) * vec3(.58, .47, .34);
  }
`;

export function snowUniforms() {
  return { uSnow: snowCover, uWinterFrost: winterFrost };
}
