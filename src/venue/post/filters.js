export const POST_CONTRACTS = {
  funds: '0xc1db5b459bbaf9aedb52e71937566856fee67c4a',
  accounts: '0xd1712d826e8cbd0208da1f10d8a85484c2c77564',
  settler: '0x03a13352ef67977d1601ec1276e9bc27c0ee7b75',
};

export const POST_TOPICS = {
  out: '0x3b82ed17e636ef640e09686b7ce8c33e66435a7881426bf859c95b838108ac42',
  in: '0x9f767eb2dcbb0e39d85424879fb9d0820808be50b2b1035f150d672fbfaa1be0',
  account: '0x91bca8146e78e5a67063d09859bff05b012fe8ae8cddc90011193928005cb8ea',
  intent: '0x33ad71bd98462662ffd794013926da846b36bc3333dc29ef5695c0c0452f9615',
};

const letters = [POST_TOPICS.out, POST_TOPICS.in];
export const POST_FILTER = { address: [POST_CONTRACTS.funds, POST_CONTRACTS.accounts], topics: [[...letters, POST_TOPICS.account]] };
export const INTENT_TYPES = [1, 2, 3, 5, 6, 7, 9];
export const intentTopic = type => '0x' + type.toString(16).padStart(64, '0');
export const INTENT_FILTER = { address: POST_CONTRACTS.settler,
  topics: [[POST_TOPICS.intent], null, INTENT_TYPES.map(intentTopic)] };
export const postMapSample = {
  blocks: 20, everyMs: 120_000, filters: [{ address: POST_CONTRACTS.funds, topics: [letters] }],
  matches: log => !log?.removed && log?.address?.toLowerCase() === POST_CONTRACTS.funds && letters.includes(log.topics?.[0]?.toLowerCase()),
};
