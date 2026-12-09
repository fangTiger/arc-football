import { TRANSFER_TOPIC } from '../../config.js';
import { address, logFields, topicAddress, words } from '../log-fields.js';
import { isTxHash } from '../rules.js';

export const AGENT_REGISTRIES = {
  identity: '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432',
  reputation: '0x8004baa17c55a88189ae136b182e5fda19de9b63',
  validation: '0x8004cc8439f36fd5f9f049d9ff86523df6daab58',
};

// 完整签名与主网抽样见 add-venue-agents/design.md。
export const AGENT_TOPICS = {
  Registered: '0xca52e62c367d81bb2e328eb795f7c7ba24afb478408a26c0e201d155c449bc4a',
  MetadataSet: '0x2c149ed548c6d2993cd73efe187df6eccabe4538091b33adbd25fafdb8a1468b',
  MetadataUpdate: '0xf8e1a15aba9398e019f0b49df1a4fde98ee17ae345cb5f6b5e2c27f5033e8ce7',
  URIUpdated: '0x3a2c7fffc2cba7582c690e3b82c453ea02a308326a98a3ad7576c606336409fb',
  Approval: '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925',
  ApprovalForAll: '0x17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31',
  NewFeedback: '0x6a4a61743519c9d648a14e6493f47dbe3ff1aa29e7785c96c8326a205e58febc',
  FeedbackRevoked: '0x25156fd3288212246d8b008d5921fde376c71ed14ac2e072a506eb06fde6d09d',
  ResponseAppended: '0xb1c6be0b5b8aef6539e2fac0fd131a2faa7b49edf8e505b5eb0ad487d56051d4',
  ValidationRequest: '0x530436c3634a98e1e626b0898be2f1e9980cc1bd2a78c07a0aba52d0a48a5059',
  ValidationResponse: '0xafddf629e874ccc3963b6a888c477bd464a6c8525024fc88759ea3b2326349ae',
};
export const AGENT_FILTERS = [{ address: Object.values(AGENT_REGISTRIES) }];

const identity = [AGENT_TOPICS.Registered, AGENT_TOPICS.MetadataSet, AGENT_TOPICS.MetadataUpdate, AGENT_TOPICS.URIUpdated];
const reputation = new Map(['NewFeedback', 'FeedbackRevoked', 'ResponseAppended'].map(name => [AGENT_TOPICS[name], name]));
const validation = new Map(['ValidationRequest', 'ValidationResponse'].map(name => [AGENT_TOPICS[name], name]));
const idAt = word => isTxHash(word) ? BigInt(word).toString() : undefined;
export const isAgentRegistry = value => AGENT_FILTERS[0].address.includes(value);
export const isAgentCompanion = topic => [TRANSFER_TOPIC, AGENT_TOPICS.Approval, AGENT_TOPICS.ApprovalForAll].includes(topic);
export function parseAgent(log, { now = Date.now(), animate } = {}) {
  const emitter = address(log?.address);
  if (!isAgentRegistry(emitter)) return null;
  const topics = log.topics;
  const topic = topics?.[0]?.toLowerCase?.();
  if (!isTxHash(topic) || isAgentCompanion(topic)) return null;
  const fields = logFields(log, now);
  if (!fields) return null;

  let kind, agentId, owner, updatedBy, clientAddress, validatorAddress, type;
  // 只有 ERC-4906 的单个定长字读取 data。其余事件从索引字段取值。
  if (emitter === AGENT_REGISTRIES.identity) {
    if (!identity.includes(topic)) return null;
    const registered = topic === AGENT_TOPICS.Registered;
    const updated = topic === AGENT_TOPICS.MetadataUpdate;
    kind = registered ? 'agentRegistration' : 'agentMetadata';
    agentId = updated ? words(log.data, 1)?.[0].toString() : idAt(topics[1]);
    if (registered) owner = topicAddress(topics[2]);
    if (topic === AGENT_TOPICS.URIUpdated) updatedBy = topicAddress(topics[2]);
    if (agentId == null || (registered && !owner)) return null;
  } else if (emitter === AGENT_REGISTRIES.reputation) {
    kind = 'agentFeedback';
    type = reputation.get(topic) ?? 'otherReputation';
    if (type !== 'otherReputation') {
      agentId = idAt(topics[1]);
      clientAddress = topicAddress(topics[2]);
    }
  } else {
    kind = 'agentValidation';
    type = validation.get(topic);
    if (type) {
      agentId = idAt(topics[2]);
      validatorAddress = topicAddress(topics[1]);
    }
  }
  return { ...fields, kind, agentId, owner, updatedBy, clientAddress, validatorAddress, type, animate, registry: emitter };
}

export const agentsMapSample = {
  filters: AGENT_FILTERS, blocks: 30, everyMs: 120_000, matches: log => Boolean(parseAgent(log)),
};
