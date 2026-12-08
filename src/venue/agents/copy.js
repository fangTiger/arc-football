import { registerTranslations } from '../../i18n.js';

registerTranslations({
  zh: {
    agentRegistration: '登记', agentMetadata: '资料变更', agentFeedback: '评价', agentValidation: '验证',
    agentNewFeedback: '新增评价', agentFeedbackRevoked: '撤销评价', agentResponseAppended: '追加回应',
    agentOtherReputation: '其他声誉事件', agentValidationRequest: '请求验证', agentValidationResponse: '回应验证',
    agentBatch: '疑似批量登记', agentBatchShare: '批量登记占比', agentId: '代理编号', agentOwner: '所有者',
    agentEvent: '事件类型', agentsReport: '事务所时段报告', agentArchives: '身份档案',
    agentQueue: '取号', agentStandby: '等候叫号', agentCall: '请 #{id} 到 {window} 号窗口',
    agentNotice: 'ERC-8004 是链上代理身份标准。登记只说明链上发生了这件事，不代表这个代理真实在运营。',
  },
  en: {
    agentRegistration: 'Registration', agentMetadata: 'Profile Change', agentFeedback: 'Feedback', agentValidation: 'Validation',
    agentNewFeedback: 'New Feedback', agentFeedbackRevoked: 'Feedback Revoked', agentResponseAppended: 'Response Added',
    agentOtherReputation: 'Other Reputation Event', agentValidationRequest: 'Validation Requested', agentValidationResponse: 'Validation Responded',
    agentBatch: 'Suspected Batch Registrations', agentBatchShare: 'Batch Share', agentId: 'Agent ID', agentOwner: 'Owner',
    agentEvent: 'Event Type', agentsReport: 'Registry Period Report', agentArchives: 'Identity Archive',
    agentQueue: 'Take a Ticket', agentStandby: 'Awaiting Next Ticket', agentCall: '#{id}, please go to window {window}',
    agentNotice: 'ERC-8004 is an on-chain agent identity standard. Registration records an on-chain event and does not establish that an agent is operating.',
  },
});
