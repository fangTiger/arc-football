# 开发者工坊、流动性码头入口、meme 发射台与链上画廊地标外观

## 背景

外观升级第三批（港口与市集，气派分均为 3）。开发者工坊是一栋平淡的锯齿仓房，门前被集装箱挡住；流动性码头入口只是一条低长牌楼，淹没在堆场里；meme 发射台是暗盒子小店加简陋支架；链上画廊是平顶方盒。延续前两批做法，以暖金灯光、深色体量和独立剪影重塑四处原址。

## 变更

- 开发者工坊改为港口造船工坊大厅：加高的深色主厅、锯齿屋顶暖光采光窗、发光拱形大门，门前横跨暖金龙门吊作为远景剪影，吊车小车缓慢往返；入口前清出到达空间。
- 流动性码头入口改为港务门楼：两座带暖金灯冠的高塔夹住桁架横梁与原有招牌，横梁上一条缓慢流动的光带，两侧登记厅与门前光池。
- meme 发射台改为发射场：加高机库与发光大门，高耸发射塔托起原创卡通火箭，发射圈地面发光，塔身光脉冲缓慢上升。
- 链上画廊改为美术馆：宽台阶、细金柱廊与深色石材主体，屋顶发光玻璃灯笼厅，外墙原创画作轮流缓慢点亮。

共用现有外观分块与几何合批，远景保留地标轮廓，动画只在近景播放并尊重减少动态效果，聚焦机位为右侧介绍卡留位。原场所位置、标注锚点、入口与卡片流程不变。

## 影响

- 受影响规范：venue-workshop、venue-dock、venue-launchpad、venue-gallery
- 受影响代码：src/venue/{workshop,launchpad,gallery}/exterior.js、新增 src/venue/dock/exterior.js、src/world/{places,exteriors,exterior-detail,controls,labels,port-yard}.js、tests/landmark-exteriors.test.mjs、tools/check-bundle.mjs
