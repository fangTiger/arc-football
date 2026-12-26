// 夜窗：按真实尺寸排布的窗灯，供俯瞰和漫游远景共用。
// 每扇窗的亮度服从长尾分布，并按租户、楼层分组亮灭；窗户小于像素时，把相邻窗逐级合并成一格，
// 平均亮度不变、起伏随合并数量减小，所以远处是柔和的光斑加零星亮点，推近时连续变细，不闪也不跳。

/** 窗格尺寸（米）：[开间, 层高]。住宅 2.6 × 3.1，写字楼 1.5 × 4。 */
export const WINDOW = { home: [2.6, 3.1], office: [1.5, 4] };

const pair = values => values.map(value => value.toFixed(1)).join(', ');

export const NIGHT_GLSL = `
  float nightHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  // 三个随机数相加近似钟形分布。三个数取自同一次散列，省去两次计算
  float nightBell(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return (dot(fract((q.xxy + q.yzz) * q.zyx), vec3(1.)) - 1.5) * 2.; }
  // 一组窗的起伏。span 是当前一格包含的窗数，group 是这一组的大小；格子比组大时起伏按数量减小
  float nightGroup(vec2 id, vec2 span, vec2 group, float seed, float swing) {
    vec2 unit = max(span, group);
    float many = max(1., span.x / group.x) * max(1., span.y / group.y), s = swing / sqrt(many);
    return exp(s * nightBell(floor((id + .5) * span / unit) + seed) - s * s * .5);
  }
  vec3 nightTint(float roll, bool office) {
    if (office) return roll < .22 ? vec3(1., .74, .46) : roll < .72 ? vec3(1., .89, .72) : vec3(.84, .94, 1.);
    return roll < .34 ? vec3(1., .60, .30) : roll < .74 ? vec3(1., .74, .46) : roll < .93 ? vec3(1., .88, .70) : vec3(.72, .87, 1.);
  }
  // 一格窗的颜色与亮度。level 是合并级数，0 为单扇窗
  vec3 nightCell(vec2 grid, float level, float seed, float occupancy, bool office) {
    // 写字楼的窗格窄而高，合并时横向多并一倍，使每格接近方形
    vec2 span = vec2(exp2(level) * (office && level > .5 ? 2. : 1.), exp2(level)), id = floor(grid / span);
    float many = span.x * span.y;
    // 整片楼层、租户或住户两级成组
    float wing = nightGroup(id, span, office ? vec2(48., 6.) : vec2(9., 7.), seed * 91. + 3., office ? .8 : .55);
    float tenant = !office && level > 1.5 ? 1. : nightGroup(id, span, office ? vec2(9., 1.) : vec2(3., 1.), seed * 57. + 11., office ? 1.05 : .5); // 住宅合并到四扇以上后，逐户差别已看不出
    float chance = clamp(occupancy * wing * tenant, .004, .96);
    float loud = office ? .65 : .95; // 单扇窗亮度的起伏
    vec3 mean = office ? vec3(1., .82, .60) : vec3(1., .70, .42);
    float roll = nightHash(floor((id + .5) * span / max(span, office ? vec2(9., 1.) : vec2(1.))) + seed * 23.);
    vec3 tint = mix(mean, nightTint(roll, office), 1. / sqrt(sqrt(many)));
    if (level < .5) {
      float lit = step(nightHash(id + seed * 131.), chance);
      return tint * lit * exp(loud * nightBell(id + seed * 7. + 5.) - loud * loud * .5);
    }
    float swing = log(1. + (exp(loud * loud) / chance - 1.) / many), s = sqrt(max(swing, 0.));
    return tint * chance * min(9., exp(s * nightBell(id + seed * 7. + level * 13.) - swing * .5));
  }
  /**
   * 墙上一点的窗灯。at 为沿墙与离地的米数，foot 为一个像素覆盖的米数。
   * 返回值以“一扇普通亮窗”为 1，已乘上窗洞面积。
   */
  vec3 nightWindows(vec2 at, vec2 foot, float seed, float occupancy, bool office) {
    vec2 unit = office ? vec2(${pair(WINDOW.office)}) : vec2(${pair(WINDOW.home)}), grid = at / unit, soft = foot / unit;
    float level = log2(max(1., max(soft.x * (office ? .6 : 1.), soft.y) * 1.25)), low = floor(level);
    vec2 cell = fract(grid), id = floor(grid);
    // 单扇窗的形状：窗帘高低不一，上半截靠近吊灯更亮
    float drawn = office ? 1. : mix(.45, 1., nightHash(id * 1.7 + seed * 3.));
    vec2 half_ = office ? vec2(.45, .33) : vec2(.27, .27), middle = vec2(.5, office ? .60 : .53), gap = abs(cell - middle);
    vec2 edge = clamp((half_ - gap) / max(soft, vec2(.02)) + .5, 0., 1.);
    float shape = edge.x * edge.y * mix(.5, 1.35, smoothstep(middle.y - half_.y, middle.y + half_.y, cell.y)) * mix(.55, 1., step(1. - drawn, (cell.y - middle.y) / half_.y * .5 + .5));
    float area = half_.x * half_.y * 4. * (office ? .92 : .80);
    float fine = 1. - smoothstep(.30, .80, max(soft.x, soft.y));
    vec3 near = level - low < .65 ? nightCell(grid, low, seed, occupancy, office) * (low < .5 ? mix(area, shape, fine) : area) : vec3(0.);
    // 只在两级交界处同时算两级，其余像素算一级，省一半计算
    float next = smoothstep(.35, .65, level - low);
    if (next <= 0.) return near;
    vec3 far = nightCell(grid, low + 1., seed, occupancy, office) * area;
    return next >= 1. ? far : mix(near, far, next);
  }
`;
