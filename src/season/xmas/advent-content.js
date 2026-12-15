// 日期顺序采用设计附录 A，视频标题与实际发布状态由放映厅目录提供。
export const ADVENT = [
  ['clock', 'ep01-arc-basics', 'Arc 兼容以太坊虚拟机，可以执行智能合约。', 'Arc is EVM-compatible and can run smart contracts.'],
  ['stadium', 'ep02-transaction', '一笔交易可以产生多条日志，也可能没有任何转账。', 'One transaction can emit several logs or contain no transfers.'],
  ['mint', 'ep03-usdc-mint-burn', '铸造增加链上的 USDC 供应量，销毁减少供应量。', 'Minting adds to the on-chain USDC supply. Burning reduces it.'],
  ['bridge', 'ep04-cctp', 'CCTP 在源链销毁代币，并在目标链铸造等额代币。', 'CCTP burns tokens on the source chain and mints the equivalent amount on the destination chain.'],
  ['vault', 'ep05-gateway', 'Circle Gateway 汇集受支持链上的 USDC 余额。', 'Circle Gateway unifies USDC balances across supported chains.'],
  ['vending', 'ep06-x402', 'x402 利用 HTTP 402 让客户端按服务请求付款。', 'x402 uses HTTP 402 so clients can pay for a service request.'],
  ['vending', 'after-class-ep01-here', '付费请求里核对收款地址、资产和金额。', 'Check the recipient, asset and amount in a payment request.'],
  ['agents', 'ep07-erc8004', 'ERC-8004 注册表可以记录代理身份；登记本身无法证明代理可信。', 'ERC-8004 registries can record an agent’s identity. Registration alone offers no assurance of trust.'],
  ['fx', 'ep08-stablefx', 'StableFX 支持稳定币间的外汇结算。', 'StableFX supports foreign-exchange settlement between stablecoins.'],
  ['bazaar', 'ep09-dex', '去中心化交易所通过智能合约完成代币兑换。', 'Decentralized exchanges use smart contracts to swap tokens.'],
  ['keys', 'ep10-approve', 'ERC-20 授权允许指定地址在额度内动用代币。', 'An ERC-20 approval lets a spender use tokens up to an allowance.'],
  ['keys', 'after-class-ep02-click', '把 ERC-20 授权额度设为零可以撤销剩余额度。', 'Setting an ERC-20 allowance to zero revokes the remaining allowance.'],
  ['apartments', 'ep11-smart-accounts', 'ERC-4337 智能账户可以在合约中定义自己的验证规则。', 'ERC-4337 smart accounts can define their own validation rules in a contract.'],
  ['lending', 'ep12-lending', '超额抵押借贷中，抵押品价值跌破协议阈值时，仓位可能被清算。', 'An overcollateralized position can be liquidated when collateral value drops below the protocol threshold.'],
  ['launchpad', 'ep13-token-launch', '代币名称可以重复，核对资产请看合约地址。', 'Token names can repeat. Verify the asset by its contract address.'],
  ['launchpad', 'after-class-ep04-rename', '换名后仍可用链和合约地址识别同一个代币。', 'A chain and contract address can identify a token even after a rename.'],
  ['workshop', 'ep14-contracts', '有些代理合约可更换实现，查看权限有助于了解谁能升级。', 'Some proxy contracts can change implementations. Check upgrade permissions to see who can do it.'],
  ['keys', 'ep10-approve', '警惕假节日空投。先核对网站和授权对象，拒绝来路不明的签名请求。', 'Watch for fake holiday airdrops. Verify the site and spender before signing and reject unexpected requests.'],
  ['gallery', 'ep15-assets-nft', 'NFT 通常用链、合约地址和代币编号来识别。', 'An NFT is usually identified by its chain, contract address and token ID.'],
  ['post', 'ep16-card-payments', '有人冒充客服索取礼品卡验证码或要求转账验证时，请从官方渠道重新联系。', 'If someone claiming to be support asks for a gift card code or verification transfer, contact support through an official channel.'],
  ['clock', 'after-class-ep03-stamp', '区块头带有时间戳，应用可用它划分链上记录的时间窗口。', 'A block header includes a timestamp that applications can use to group activity into time windows.'],
  ['post', 'ep16-card-payments', '一条链上结算记录通常只展示有限字段，不能据此还原购物小票。', 'An on-chain settlement record usually has limited fields and cannot reconstruct a shopping receipt.'],
  ['launchpad', 'ep13-token-launch', '警惕仿冒节日代币。名称与符号都可被复制，请核对官方公布的链和合约地址。', 'Watch for holiday token impersonations. Names and symbols can be copied, so verify the network and official contract address.'],
  ['stadium', 'ep02-transaction', '确认转账前，对照可信来源核对网络和完整收款地址。已确认的转账通常无法撤回。', 'Check the network and full recipient address against a trusted source. A confirmed transfer is generally irreversible.'],
];

export const SAFETY_DOORS = new Set([18, 20, 23, 24]);
