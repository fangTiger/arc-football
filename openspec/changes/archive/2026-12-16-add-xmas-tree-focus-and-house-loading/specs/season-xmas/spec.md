## ADDED Requirements

### Requirement: 节日开屏插画

节日开启时，城市开屏 SHALL 使用 Arc City Stories 28 号插画 Christmas House 作为节日加载图：3:1 横幅完整居中显示、不裁掉人物与招牌，上下空白由同一插画放大模糊压暗的暖光底铺满；按视口宽度与设备像素比选择 1440 或 2172 像素宽的 WebP。节日关闭时 SHALL 不请求这两张图。

#### Scenario: 节日首访
- **WHEN** 节日开启时打开城市且开屏尚未结束
- **THEN** 开屏中部完整显示 28 号插画，上下为同图模糊暖光，进度条与文案仍在左下

#### Scenario: 高分屏
- **WHEN** 视口宽 1920、设备像素比为 2
- **THEN** 开屏选择 2172 像素宽的插画
