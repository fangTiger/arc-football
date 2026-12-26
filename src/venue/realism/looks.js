// 各场所写实层的微调。没有写出的项目用默认值。
// plate 使用离线渲染底图（shine 叠加在底图上的灯窗，dims 跟随场所调暗）；light 主光与环境反射；trees 换掉的树；shared 室内挂在城市场景下（灯塔），只改自己的那一组；scale 真人相对原人形的比例；pick 指定会动件的材质（2 为漆面，码头卡车的橙漆会被误认成木头）
const plate = {};
export const LOOKS = {
  fx: { plate }, mint: { plate, light: { ambient: 2.4, reflect: 1.1 } }, vault: { plate }, gold: { plate, light: { fill: 1 } }, exchange: { plate }, lending: { plate },
  workshop: { plate }, dock: { plate, pick: () => 2 }, lighthouse: { shared: true }, bridge: { plate, fleet: true }, launchpad: { plate },
  bazaar: { plate }, vending: { plate }, keys: { plate }, gallery: { plate }, arcade: { plate },
  post: { plate }, apartments: { plate: { shine: mesh => mesh.isInstancedMesh && mesh.geometry.type === 'PlaneGeometry' && mesh.instanceMatrix.count === 600 }, trees: { hide: ['63745b', '544039'], height: 10.5, at: [[-24, 8], [24, 8], [32, 9], [-31, 8], [-19, 53], [21, 54], [31, 52]] } },
  council: { plate, light: { key: 3.2, fill: 1.15, reach: 16 } }, agents: { plate, light: { from: [.2, 1, .3], top: 3 } }, cinema: { plate: { dims: true }, light: { key: 1.5, tint: '#c9d6ec', fill: .38, from: [.1, .8, -.7], reach: 18, reflect: .3 } }, newsstand: { plate, trees: { hide: ['435c4b', '544944'], height: 5.4, at: [[-6.75, -3.4, .3], [6.4, -4.1, .3], [12.6, -3.5, .3]] } },
};
