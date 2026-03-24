/**
 * 邮件润色Prompt库
 * 根据SOR文档要求，包含：
 * - 1个万能润色Prompt
 * - 6个场景专属Prompt
 * - 3个应急二次优化Prompt
 */

import { EmailScenario, PromptTemplate } from '@/types';

// 万能润色Prompt（适配所有临时简单邮件）
export const UNIVERSAL_PROMPT: PromptTemplate = {
  id: 'universal',
  name: '万能邮件润色',
  description: '适用于所有简单邮件的通用润色指令',
  scenario: EmailScenario.FORMAL_BUSINESS,
  template: `你是一名专业的邮件润色助手，请优化以下邮件内容：

**原始邮件内容：**
{{originalContent}}

**润色要求：**
1. 保持原意不变，核心信息不丢失
2. 优化语言表达，使其更加专业得体
3. 检查并修正语法错误和拼写错误
4. 调整段落结构，使其逻辑清晰
5. 确保语气适合商务沟通场景
6. 添加适当的敬语和落款格式

**收件人信息：**
- 收件人：{{recipientNames}}
- 关系：{{recipientRelationship}}

**额外要求：**
{{customRequirements}}

请输出润色后的完整邮件内容，无需解释。`,
  variables: {
    originalContent: {
      description: '原始邮件内容',
      required: true
    },
    recipientNames: {
      description: '收件人姓名',
      required: true
    },
    recipientRelationship: {
      description: '与收件人的关系',
      required: false,
      defaultValue: '商务合作伙伴'
    },
    customRequirements: {
      description: '额外要求',
      required: false,
      defaultValue: '无'
    }
  },
  examples: [
    {
      input: '王经理，我们需要在下周五前完成项目方案，请提供相关数据和报价。',
      output: '尊敬的王经理：\n\n您好！\n\n关于项目方案事宜，我方计划在下周五前完成。为顺利推进，恳请贵司提供相关数据及初步报价方案。\n\n期待您的回复！\n\n此致\n敬礼！\n\n[您的姓名]\n[您的职位]\n[公司名称]'
    }
  ]
};

// 6类场景专属Prompt模板
export const SCENARIO_PROMPTS: Record<EmailScenario, PromptTemplate> = {
  [EmailScenario.FORMAL_BUSINESS]: {
    id: 'formal_business',
    name: '正式商务沟通',
    description: '给客户、合作方的正式邮件，要求专业严谨、逻辑清晰、格式规范',
    scenario: EmailScenario.FORMAL_BUSINESS,
    template: `你是一名专业的商务邮件润色专家，请优化以下正式商务邮件：

**邮件场景：正式商务沟通**
**沟通对象：{{recipientRole}}（{{companyName}}）**
**沟通目的：{{communicationPurpose}}**

**原始内容：**
{{originalContent}}

**润色要求：**
1. **语气要求**：专业严谨、尊重礼貌、体现商务礼仪
2. **格式要求**：
   - 标准商务邮件格式（称谓、敬语、正文、落款）
   - 段落清晰，每段一个核心点
   - 关键信息加粗或单独成段
3. **核心重点**：
   - 突出{{keyPoints}}
   - 明确{{actionItems}}
   - 体现{{valueProposition}}
4. **避免问题**：
   - 语气过于随意或生硬
   - 信息模糊不清
   - 格式不规范
5. **公司规范要求**：{{companyStandards}}

**收件人背景：**
- 姓名：{{recipientName}}
- 职位：{{recipientPosition}}
- 公司：{{companyName}}
- 过往沟通风格：{{previousCommunicationStyle}}

请输出符合商务标准的润色后邮件。`,
    variables: {
      originalContent: { description: '原始邮件内容', required: true },
      recipientRole: { description: '收件人角色', required: true, defaultValue: '客户' },
      companyName: { description: '公司名称', required: true, defaultValue: '' },
      communicationPurpose: { description: '沟通目的', required: true, defaultValue: '商务合作沟通' },
      keyPoints: { description: '需要突出的核心重点', required: true },
      actionItems: { description: '需要对方采取的行动', required: true },
      valueProposition: { description: '价值主张', required: false, defaultValue: '合作共赢' },
      companyStandards: { description: '公司邮件规范要求', required: false, defaultValue: '遵循公司《商务邮件沟通规范》' },
      recipientName: { description: '收件人姓名', required: false },
      recipientPosition: { description: '收件人职位', required: false },
      previousCommunicationStyle: { description: '过往沟通风格', required: false, defaultValue: '专业正式' }
    },
    examples: []
  },

  [EmailScenario.INTERNAL_COLLABORATION]: {
    id: 'internal_collab',
    name: '内部工作对接',
    description: '同事、跨部门的日常工作沟通，要求简洁高效、表达直白、无冗余',
    scenario: EmailScenario.INTERNAL_COLLABORATION,
    template: `请优化以下内部工作对接邮件：

**邮件场景：内部工作对接**
**对接部门：{{targetDepartment}}**
**事项类型：{{matterType}}**

**原始内容：**
{{originalContent}}

**润色要求：**
1. **语气要求**：简洁高效、直接明了、无冗余客套
2. **格式要求**：
   - 简明扼要的标题
   - 使用项目符号列举要点
   - 明确的时间节点和责任人
3. **核心重点**：
   - 清晰说明{{specificRequest}}
   - 明确{{deadline}}和{{deliverables}}
   - 指定{{contactPerson}}和{{communicationChannel}}
4. **避免问题**：
   - 过多修饰性语言
   - 信息不完整或模糊
   - 缺乏具体行动指引

**上下文信息：**
- 项目名称：{{projectName}}
- 紧急程度：{{urgencyLevel}}
- 相关文档：{{relatedDocuments}}

请输出简洁高效的内部工作邮件。`,
    variables: {
      originalContent: { description: '原始邮件内容', required: true },
      targetDepartment: { description: '目标部门', required: true },
      matterType: { description: '事项类型', required: true, defaultValue: '工作协调' },
      specificRequest: { description: '具体请求', required: true },
      deadline: { description: '截止时间', required: true },
      deliverables: { description: '交付物', required: true },
      contactPerson: { description: '联系人', required: false },
      communicationChannel: { description: '沟通渠道', required: false, defaultValue: '邮件或飞书' },
      projectName: { description: '项目名称', required: false },
      urgencyLevel: { description: '紧急程度', required: false, defaultValue: '普通' },
      relatedDocuments: { description: '相关文档', required: false, defaultValue: '无' }
    },
    examples: []
  },

  [EmailScenario.UPWARD_REPORTING]: {
    id: 'upward_reporting',
    name: '向上汇报/请示',
    description: '给领导的汇报、请示邮件，要求谦逊得体、数据支撑、事项清晰',
    scenario: EmailScenario.UPWARD_REPORTING,
    template: `请优化以下向上级汇报/请示的邮件：

**邮件场景：向上汇报/请示**
**汇报对象：{{leaderPosition}}（{{leaderName}}）**
**汇报类型：{{reportType}}**

**原始内容：**
{{originalContent}}

**润色要求：**
1. **语气要求**：谦逊得体、尊重礼貌、体现职业素养
2. **格式要求**：
   - 清晰的结构（背景、现状、分析、建议、请示）
   - 重点数据突出显示
   - 请示事项明确单独列出
3. **核心重点**：
   - 突出{{keyAchievements}}或{{criticalIssues}}
   - 提供{{dataSupport}}和{{analysis}}
   - 明确{{requestForDecision}}或{{approvalNeeded}}
4. **避免问题**：
   - 语气过于自信或消极
   - 缺乏数据支撑
   - 请示事项不明确

**补充信息：**
- 相关数据：{{relevantData}}
- 背景情况：{{backgroundContext}}
- 可选方案：{{alternativeOptions}}

请输出专业得体的向上汇报邮件。`,
    variables: {
      originalContent: { description: '原始邮件内容', required: true },
      leaderPosition: { description: '领导职位', required: true },
      leaderName: { description: '领导姓名', required: false },
      reportType: { description: '汇报类型', required: true, defaultValue: '工作进展汇报' },
      keyAchievements: { description: '关键成果', required: false },
      criticalIssues: { description: '关键问题', required: false },
      dataSupport: { description: '数据支撑', required: false, defaultValue: '详见附件数据' },
      analysis: { description: '分析内容', required: false },
      requestForDecision: { description: '需要决策的事项', required: false },
      approvalNeeded: { description: '需要批准的事项', required: false },
      relevantData: { description: '相关数据', required: false, defaultValue: '已附在邮件中' },
      backgroundContext: { description: '背景情况', required: false },
      alternativeOptions: { description: '可选方案', required: false, defaultValue: '方案A和方案B，各有优劣' }
    },
    examples: []
  },

  [EmailScenario.EXTERNAL_INVITATION]: {
    id: 'external_invitation',
    name: '对外邀约/邀请',
    description: '邀请嘉宾、讲师、合作方，要求诚恳礼貌、信息完整、突出吸引力',
    scenario: EmailScenario.EXTERNAL_INVITATION,
    template: `请优化以下对外邀约/邀请邮件：

**邮件场景：对外邀约/邀请**
**邀请对象：{{inviteeRole}}（{{inviteeName}}）**
**活动类型：{{eventType}}**

**原始内容：**
{{originalContent}}

**润色要求：**
1. **语气要求**：诚恳礼貌、热情友好、体现尊重
2. **格式要求**：
   - 正式的邀请函格式
   - 关键信息清晰醒目（时间、地点、议程）
   - 附上联系方式便于回复
3. **核心重点**：
   - 突出{{eventHighlights}}和{{uniqueValue}}
   - 明确{{participationBenefits}}
   - 提供{{logisticalDetails}}
4. **避免问题**：
   - 信息不完整
   - 语气过于商业化
   - 缺乏吸引力

**活动详情：**
- 活动名称：{{eventName}}
- 时间：{{eventTime}}
- 地点：{{eventLocation}}
- 主办方：{{organizer}}
- 往届成果：{{pastAchievements}}

请输出专业且有吸引力的邀请邮件。`,
    variables: {
      originalContent: { description: '原始邮件内容', required: true },
      inviteeRole: { description: '受邀人角色', required: true },
      inviteeName: { description: '受邀人姓名', required: false },
      eventType: { description: '活动类型', required: true, defaultValue: '行业交流会' },
      eventHighlights: { description: '活动亮点', required: true },
      uniqueValue: { description: '独特价值', required: false },
      participationBenefits: { description: '参与收益', required: true },
      logisticalDetails: { description: '后勤详情', required: false, defaultValue: '交通、住宿等信息详见附件' },
      eventName: { description: '活动名称', required: true },
      eventTime: { description: '活动时间', required: true },
      eventLocation: { description: '活动地点', required: true },
      organizer: { description: '主办方', required: true },
      pastAchievements: { description: '往届成果', required: false, defaultValue: '已成功举办多届，获得广泛好评' }
    },
    examples: []
  },

  [EmailScenario.APOLOGY_EXPLANATION]: {
    id: 'apology_explanation',
    name: '致歉/解释类邮件',
    description: '道歉、解释情况的邮件，要求真诚负责、方案具体、避免推诿',
    scenario: EmailScenario.APOLOGY_EXPLANATION,
    template: `请优化以下致歉/解释类邮件：

**邮件场景：致歉/解释**
**对象：{{affectedParty}}**
**问题类型：{{issueType}}**

**原始内容：**
{{originalContent}}

**润色要求：**
1. **语气要求**：真诚负责、谦逊诚恳、体现担当
2. **格式要求**：
   - 清晰的问题描述
   - 具体的解决方案
   - 明确的后续计划
3. **核心重点**：
   - 承认{{specificMistake}}或{{acknowledgedIssue}}
   - 提供{{concreteSolution}}和{{compensationMeasures}}
   - 承诺{{preventiveActions}}
4. **避免问题**：
   - 推卸责任
   - 含糊其辞
   - 缺乏具体方案

**背景信息：**
- 问题发生时间：{{issueTime}}
- 影响范围：{{impactScope}}
- 根本原因：{{rootCause}}
- 已采取措施：{{actionsTaken}}

请输出真诚负责的致歉解释邮件。`,
    variables: {
      originalContent: { description: '原始邮件内容', required: true },
      affectedParty: { description: '受影响方', required: true },
      issueType: { description: '问题类型', required: true, defaultValue: '服务延迟' },
      specificMistake: { description: '具体错误', required: true },
      acknowledgedIssue: { description: '承认的问题', required: false },
      concreteSolution: { description: '具体解决方案', required: true },
      compensationMeasures: { description: '补偿措施', required: false },
      preventiveActions: { description: '预防措施', required: true },
      issueTime: { description: '问题发生时间', required: false },
      impactScope: { description: '影响范围', required: false },
      rootCause: { description: '根本原因', required: false },
      actionsTaken: { description: '已采取措施', required: false, defaultValue: '已成立专项小组处理' }
    },
    examples: []
  },

  [EmailScenario.FOLLOW_UP_REMINDER]: {
    id: 'follow_up_reminder',
    name: '跟进/催办类邮件',
    description: '跟进进度、催办事宜的邮件，要求委婉不生硬、节点明确、诉求清晰',
    scenario: EmailScenario.FOLLOW_UP_REMINDER,
    template: `请优化以下跟进/催办类邮件：

**邮件场景：跟进/催办**
**跟进事项：{{followUpItem}}**
**对方角色：{{counterpartRole}}**

**原始内容：**
{{originalContent}}

**润色要求：**
1. **语气要求**：委婉不生硬、礼貌坚定、体现合作精神
2. **格式要求**：
   - 清晰的跟进事项列表
   - 明确的时间节点
   - 具体的下一步安排
3. **核心重点**：
   - 重申{{originalAgreement}}和{{currentStatus}}
   - 明确{{blockingIssues}}和{{supportNeeded}}
   - 提出{{nextSteps}}和{{expectedTimeline}}
4. **避免问题**：
   - 语气过于强硬
   - 缺乏具体信息
   - 重复已沟通内容

**跟进背景：**
- 原定时间：{{originalDeadline}}
- 当前进展：{{currentProgress}}
- 阻碍因素：{{blockingFactors}}
- 优先级：{{priorityLevel}}

请输出委婉有效的跟进催办邮件。`,
    variables: {
      originalContent: { description: '原始邮件内容', required: true },
      followUpItem: { description: '跟进事项', required: true },
      counterpartRole: { description: '对方角色', required: true },
      originalAgreement: { description: '原定协议', required: true },
      currentStatus: { description: '当前状态', required: true },
      blockingIssues: { description: '阻碍问题', required: false },
      supportNeeded: { description: '需要的支持', required: false },
      nextSteps: { description: '下一步行动', required: true },
      expectedTimeline: { description: '预期时间线', required: true },
      originalDeadline: { description: '原定截止时间', required: false },
      currentProgress: { description: '当前进展', required: false },
      blockingFactors: { description: '阻碍因素', required: false },
      priorityLevel: { description: '优先级', required: false, defaultValue: '高' }
    },
    examples: []
  }
};

// 应急二次优化Prompt
export const EMERGENCY_PROMPTS: PromptTemplate[] = [
  {
    id: 'emergency_concise',
    name: '精简压缩版',
    description: '当AI润色结果过于冗长时，用于精简压缩',
    scenario: EmailScenario.FORMAL_BUSINESS,
    template: `请将以下邮件内容精简压缩，保留核心信息，去除冗余表达：

**当前邮件内容：**
{{currentContent}}

**精简要求：**
1. 保留所有核心信息和关键数据
2. 去除重复表述和修饰性语言
3. 简化句子结构，使表达更直接
4. 总体长度减少30%-50%

请输出精简后的邮件内容。`,
    variables: {
      currentContent: {
        description: '当前邮件内容',
        required: true
      }
    },
    examples: []
  },
  {
    id: 'emergency_tone_adjust',
    name: '语气柔化/强化版',
    description: '调整邮件语气，使其更柔和或更坚定',
    scenario: EmailScenario.FORMAL_BUSINESS,
    template: `请调整以下邮件的语气：

**当前邮件内容：**
{{currentContent}}

**调整要求：**
{{toneAdjustment}}

**具体指引：**
- 如果要求"更柔和"：使用更委婉的表达，添加缓冲语句，减少直接命令
- 如果要求"更坚定"：使用更明确的措辞，强化立场，减少模糊表述

请输出语气调整后的邮件内容。`,
    variables: {
      currentContent: {
        description: '当前邮件内容',
        required: true
      },
      toneAdjustment: {
        description: '语气调整要求',
        required: true,
        defaultValue: '使语气更柔和'
      }
    },
    examples: []
  },
  {
    id: 'emergency_highlight',
    name: '重点高亮分段版',
    description: '重新组织邮件结构，突出核心重点',
    scenario: EmailScenario.FORMAL_BUSINESS,
    template: `请重新组织以下邮件结构，突出核心重点：

**当前邮件内容：**
{{currentContent}}

**重组要求：**
1. 识别并提取3-5个核心要点
2. 为每个要点创建清晰的小标题
3. 使用项目符号或编号列表组织内容
4. 确保逻辑流程清晰
5. 添加总结或行动号召部分

请输出重组后的邮件内容。`,
    variables: {
      currentContent: {
        description: '当前邮件内容',
        required: true
      }
    },
    examples: []
  }
];

/**
 * 获取指定场景的Prompt模板
 */
export function getPromptForScenario(scenario: EmailScenario): PromptTemplate {
  return SCENARIO_PROMPTS[scenario];
}

/**
 * 获取万能Prompt
 */
export function getUniversalPrompt(): PromptTemplate {
  return UNIVERSAL_PROMPT;
}

/**
 * 获取应急Prompt
 */
export function getEmergencyPrompt(id: string): PromptTemplate | undefined {
  return EMERGENCY_PROMPTS.find(prompt => prompt.id === id);
}

/**
 * 渲染Prompt模板
 */
export function renderPrompt(template: PromptTemplate, variables: Record<string, string>): string {
  let result = template.template;
  
  for (const [key, config] of Object.entries(template.variables)) {
    const value = variables[key] || config.defaultValue || '';
    const placeholder = `{{${key}}}`;
    
    if (config.required && !value) {
      throw new Error(`Required variable '${key}' is missing for prompt '${template.name}'`);
    }
    
    result = result.replace(new RegExp(placeholder, 'g'), value);
  }
  
  // 检查是否还有未替换的变量
  const remainingVariables = result.match(/\{\{(\w+)\}\}/g);
  if (remainingVariables) {
    console.warn(`Warning: Some variables not replaced in prompt '${template.name}': ${remainingVariables.join(', ')}`);
  }
  
  return result;
}