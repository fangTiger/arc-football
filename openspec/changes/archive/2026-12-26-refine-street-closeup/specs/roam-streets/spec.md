## ADDED Requirements
### Requirement: 街面近景质感
漫游时，路缘石 SHALL 呈现连续等长的石块接缝；草坪、花坛和行道树 SHALL 受街灯照亮并有深浅变化，MUST NOT 出现规则网格或大片单色。座驾尾灯在路面上的光斑 SHALL 透出沥青纹理。旧路面 MUST NOT 盖住场所门前的铺地。漫游 MUST 保持 60 帧。

#### Scenario: 沿街行驶
- **WHEN** 座驾贴着人行道行驶
- **THEN** 路沿显示一块块石材，转弯处接缝仍然连续

#### Scenario: 雪天
- **WHEN** 节日或天气开启积雪
- **THEN** 路缘石、草坪和花坛都覆有积雪

### Requirement: 低空飞行的屋顶交接
漫游升空时，俯瞰层的屋顶设备 SHALL 在旧设备收起的同一高度出现，两套设备 MUST NOT 同时显示。

#### Scenario: 低空飞行
- **WHEN** 座驾在楼顶附近低空飞行
- **THEN** 只显示一套屋顶设备，没有纯黑的檐口
