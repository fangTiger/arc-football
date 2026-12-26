// 普通楼房的外墙：俯瞰时补上暗窗、窗台、壁柱、阳台、檐下阴影和雨渍。窗格与 night-windows.js 的亮窗对齐。

/** 每栋楼的外墙底色。seed 由楼的位置决定，檐口和女儿墙用同一个函数取色。 */
export const PAINT_GLSL = `
  vec3 wallPaint(float a, bool glassy) {
    return glassy ? mix(vec3(.10, .12, .15), vec3(.17, .15, .13), a)
      : a < .16 ? vec3(.44, .37, .285) : a < .30 ? vec3(.38, .30, .235) : a < .42 ? vec3(.34, .185, .135) : a < .52 ? vec3(.27, .165, .13)
      : a < .70 ? vec3(.385, .375, .36) : a < .84 ? vec3(.30, .31, .325) : vec3(.235, .225, .22);
  }
`;

export const WALL_GLSL = `
  float wallBand(float a, float b, float x, float soft) { return clamp((x - a) / soft + .5, 0., 1.) * clamp((b - x) / soft + .5, 0., 1.); }
  /**
   * 首层店面，铺位与 facade.js 的门脸对齐。at 为沿墙与离地的米数，span 为铺位宽度。
   * 返回：rgb 为店内灯光的颜色系数，a 为遮住灯光的实体（柱子、窗棂、台基、雨棚）。
   */
  vec4 shopFront(vec2 at, vec2 foot, float span, float seed) {
    float shop = floor(at.x / span), run = fract(at.x / span) * span, roll = skyHash(vec2(shop, seed * 87.)), wide = max(foot.x, .03), tall = max(foot.y, .03);
    float fine = 1. - smoothstep(.35, 1.1, max(foot.x, foot.y));
    float solid = 1. - wallBand(.42, span - .42, run, wide);
    solid = max(solid, 1. - wallBand(.55, 3.2, at.y, tall));
    solid = max(solid, wallBand(-.055, .055, abs(fract(run / 1.35) - .5) * 1.35 - .60, wide) * .8);
    solid = max(solid, wallBand(2.42, 2.54, at.y, tall) * .8);
    float shut = step(.80, roll);
    vec3 lamp = roll < .34 ? vec3(1.75, 1.22, .70) : roll < .62 ? vec3(1.6, 1.36, 1.0) : vec3(1.15, 1.42, 1.6);
    // 货架和人影让橱窗有深浅，不是一整块白
    float shelf = .55 + .45 * skyHash(floor(at * vec2(2.2, 1.7)) + seed * 31.);
    lamp *= mix(.62, shelf * smoothstep(.2, 3., at.y) * 1.25, fine) * mix(1., .10, shut);
    return vec4(lamp, mix(.30, solid, fine));
  }
  // 住宅的窗格从二楼楼板起排，与首层店面错开；放不下整扇窗的楼层不开窗。y 为离地高度，total 为楼顶高度
  const float ROW_SHIFT = 1.55;
  float rowKept(float y, float total) { float row = floor((y - ROW_SHIFT) / 3.1); return step(.5, row) * step((row + .88) * 3.1 + ROW_SHIFT, total - 1.3); }
  /**
   * 墙面细部。at 为沿墙的米数和离地高度减 ROW_SHIFT，foot 为一个像素覆盖的米数，side 为到墙角的距离，head 为到楼顶的距离。
   * 返回：rgb 为乘在墙色上的系数，a 为暗窗玻璃的覆盖率。
   */
  vec4 wallDetail(vec2 at, vec2 foot, float side, float head, float seed) {
    vec2 unit = vec2(2.6, 3.1), grid = at / unit, cell = fract(grid), id = floor(grid), soft = max(foot / unit, vec2(.012));
    float kind = skyHash(vec2(seed * 213., 4.4)), fine = 1. - smoothstep(.30, .85, max(soft.x, soft.y));
    float open = rowKept(at.y + ROW_SHIFT, at.y + ROW_SHIFT + head);
    // 细节小于像素时只留平均明暗，全城总览时省下大部分计算
    if (fine <= 0.) return vec4(vec3(1.02 * (1. - .50 * exp(-max(head - 1.5, 0.) * .95))), .29 * open);
    float across = wallBand(-.27, .27, cell.x - .5, soft.x), pane = across * wallBand(.26, .80, cell.y, soft.y) * open;
    float trim = wallBand(-.325, .325, cell.x - .5, soft.x) * wallBand(.215, .845, cell.y, soft.y) * open - pane;
    float sill = wallBand(-.36, .36, cell.x - .5, soft.x) * wallBand(.205, .26, cell.y, soft.y) * open;
    float under = wallBand(-.34, .34, cell.x - .5, soft.x) * wallBand(.12, .205, cell.y, soft.y) * open;
    vec3 tone = vec3(1. + .30 * max(trim, 0.) + .55 * sill - .30 * under);
    if (kind < .36) {
      // 砖墙：墙角石块一长一短，窗楣浅色
      float block = mix(.75, 1.25, step(.5, fract(at.y / 1.24)));
      tone += .42 * (1. - smoothstep(block, block + foot.x, side)) * fine;
      tone += .22 * wallBand(-.36, .36, cell.x - .5, soft.x) * wallBand(.80, .885, cell.y, soft.y) * open;
    } else if (kind < .60) {
      // 壁柱：每三个开间一道，右侧带影子
      float bay = fract(grid.x / 3.) * 3. * unit.x, wide = max(foot.x, .03);
      tone += .34 * wallBand(-.01, .52, bay, wide) - .30 * wallBand(.52, .82, bay, wide);
    } else if (kind < .78) {
      // 横向线脚：每层一道浅色腰线，下面压一条暗缝
      tone += .36 * wallBand(.0, .085, cell.y, soft.y) - .30 * (wallBand(.93, 1.01, cell.y, soft.y));
    } else {
      // 阳台：隔一个开间一座，浅色楼板、深色栏杆，下方有影子
      float own = step(.5, fract(id.x * .5 + floor(seed * 7.) * .5)) * wallBand(-.46, .46, cell.x - .5, soft.x) * open;
      float bars = mix(.5, step(.5, fract(at.x / .22)), 1. - smoothstep(.05, .12, foot.x));
      tone += own * (.60 * wallBand(.075, .125, cell.y, soft.y) - .55 * wallBand(.125, .40, cell.y, soft.y) * bars + .25 * wallBand(.395, .43, cell.y, soft.y) - .45 * wallBand(-.01, .075, cell.y, soft.y));
    }
    // 窗下的空调外机
    float unitOn = step(.80, skyHash(id + seed * 61.)) * step(kind, .78);
    float box = unitOn * wallBand(-.17, .15, cell.x - .5, soft.x) * wallBand(.05, .20, cell.y, soft.y) * open;
    tone = mix(tone, vec3(1.75, 1.8, 1.85), box * .75) - .45 * unitOn * wallBand(-.15, .17, cell.x - .5, soft.x) * wallBand(-.01, .05, cell.y, soft.y) * open;
    tone = mix(vec3(1.02), tone, fine);
    float stain = skyNoise(vec2(at.x * .8 + seed * 90., at.y * .07)) * .6 + skyNoise(at * vec2(.21, .16) + seed * 40.) * .4;
    tone *= 1. + .40 * (.5 - stain) * fine;
    // 檐口下的阴影和墙角的压暗
    tone *= 1. - .50 * exp(-max(head - 1.5, 0.) * .95);
    tone *= 1. - .16 * exp(-side * .8) * fine;
    return vec4(max(tone, vec3(.12)), mix(.29 * open, pane, fine));
  }
`;
