# brand-identity Specification

## Purpose
Night City 的品牌标识：城心光轮 LOGO 在标签页图标、触屏图标、品牌区与开屏中的用法，英文组合标的构成，以及任何界面语言下都使用英文的标签页标题规则。

## Requirements

### Requirement: 品牌标识
系统 SHALL 使用“夜路灯”LOGO（深夜蓝圆形底、白色挑臂灯杆、灯下一块暖金色灯光，纯色无渐变）作为浏览器标签页图标与触屏图标；页面内（品牌区、开屏）MUST NOT 显示 LOGO 图形。品牌字标 SHALL 为英文“NIGHT CITY” + 小字“built on Arc”，中英文界面一致，MUST NOT 含中文；LOGO MUST NOT 使用任何真实品牌或代币标识。

#### Scenario: 标签页图标
- **WHEN** 用户打开地图页或任一独立游戏页
- **THEN** 标签页显示夜路灯图标，16px 下仍可辨认灯杆轮廓与暖金灯光

#### Scenario: 中文界面的品牌区
- **WHEN** 界面语言为中文
- **THEN** 品牌区只显示英文字标“NIGHT CITY”与“built on Arc”，不显示 LOGO 图形，说明文字为中文

### Requirement: 英文标签页标题
系统 SHALL 在任何界面语言下使用英文标签页标题：地图总览为“Night City · built on Arc”，处于场所时为“<场所英文名> · Night City”，独立游戏页为“<游戏英文名> · Night City”。

#### Scenario: 进入放映厅
- **WHEN** 中文界面下进入放映厅
- **THEN** 标签页标题为“Screening Room · Night City”，沿用场所文案中的英文名

#### Scenario: 返回总览
- **WHEN** 从场所返回地图总览
- **THEN** 标签页标题恢复为“Night City · built on Arc”
