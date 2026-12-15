# xmas-house Specification

## Purpose
TBD - created by archiving change add-xmas-house-tree. Update Purpose after archive.
## Requirements
### Requirement: 节日地点
系统 SHALL 仅在节日开启时提供小屋、树卡、工具栏和地点链接，按需加载室内。

#### Scenario: 城市进出
- **WHEN** 从树卡、小屋或工具栏进入并返回或后退
- **THEN** 播放转场，恢复原镜头，窗中小树反映灯色和进度，烟囱冒烟

#### Scenario: 关闭时访问
- **WHEN** 节日关闭且访问小屋链接
- **THEN** 地图不生成小屋，显示季节提示

### Requirement: 客厅和引导
系统 SHALL 提供暖色客厅、五站点、睡猫、入场城市窗景和实时雪光，以及可切换中英文的清单、目标和三步说明。

#### Scenario: 初次练习
- **WHEN** 新用户进入并跟随引导
- **THEN** 一分钟内可练习绕灯和挂一件饰品，说明可重开，低枝触发一次拨爪

### Requirement: 装树与存档
系统 SHALL 按节日日历提供两串各三圈灯、24 件固定传家饰品、三种顶饰及点灯，版本化保存在本机。

#### Scenario: 补开和换位
- **WHEN** 调试日期由十二月十日改到二十五日
- **THEN** 可开格从前十格变成全部，揭纸后有双语来历，除第 23 件留在炉架外可拖到枝上换位

#### Scenario: 首次点亮
- **WHEN** 绕完灯、举高放好顶饰、倒数并拖入插头
- **THEN** 首次有松灯泡，修好后整树亮起，关闭标签重开保留路径、样式、枝位与点灯进度，修灯不重演

### Requirement: 炉边模式
系统 SHALL 提供本地炉火、噼啪声、拨火、添柴、全屏与常亮。

#### Scenario: 兼容入口
- **WHEN** 打开旧 yule 链接或放映厅炉火频道
- **THEN** 进入小屋炉边模式，退出释放相关资源，火势只由本地节奏和操作驱动

