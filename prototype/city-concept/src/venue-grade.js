// 场所（室内）调色：钠灯暖色、暗部干净；k = 0 时是城市调色，k = 1 时是场所调色（切入时按进度插值）
import { CITY_GRADE } from './engine.js';
const V = { exposure: 1.0, bloom: [0.42, 0.5, 0.82], vig: 0.95, contrast: 1.08, toe: 0.01 };
const L = (a, b, k) => a + (b - a) * k;
export const VENUE_GRADE = {
  ...V,
  /** cityExposure：城市当前曝光（live 模式切入时传入，单独入口时不需要） */
  apply(eng, k, cityExposure = 1) {
    eng.renderer.toneMappingExposure = L(cityExposure, V.exposure, k);
    eng.bloom.strength = L(CITY_GRADE.bloom[0], V.bloom[0], k); eng.bloom.radius = L(CITY_GRADE.bloom[1], V.bloom[1], k); eng.bloom.threshold = L(CITY_GRADE.bloom[2], V.bloom[2], k);
    const G = eng.grade.uniforms; G.vig.value = L(CITY_GRADE.vig, V.vig, k); G.contrast.value = L(CITY_GRADE.contrast, V.contrast, k); G.toe.value = L(CITY_GRADE.toe, V.toe, k);
  },
};
