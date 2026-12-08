// 查地址面板“城市足迹”一节的文案，随足迹计算按需注册，不进首包。
import { registerTranslations } from '../i18n.js';

registerTranslations({
  en: {
    lookupFootprint: 'City footprint', lookupFootprintNote: 'Places are identified by USDC transfer counterparties. Places without USDC transfers, such as Vending Alley, Key Cutter and Apartments, are omitted.',
  },
  zh: {
    lookupFootprint: '城市足迹', lookupFootprintNote: '只按 USDC 转账对手方识别。售货机、钥匙铺、公寓楼等不经过 USDC 转账的场所不在此列。',
  },
});
