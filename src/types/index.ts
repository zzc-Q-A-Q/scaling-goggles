/**
 * 邮件润色服务类型定义
 */

// 邮件场景类型
export enum EmailScenario {
  FORMAL_BUSINESS = 'formal_business',      // 正式商务沟通
  INTERNAL_COLLABORATION = 'internal_collab', // 内部工作对接
  UPWARD_REPORTING = 'upward_reporting',    // 向上汇报/请示
  EXTERNAL_INVITATION = 'external_invitation', // 对外邀约/邀请
  APOLOGY_EXPLANATION = 'apology_explanation', // 致歉/解释类邮件
  FOLLOW_UP_REMINDER = 'follow_up_reminder'   // 跟进/催办类邮件
}

// 邮件场景配置
export interface EmailScenarioConfig {
  id: number;
  type: EmailScenario;
  name: string;
  description: string;
  toneRequirement: string;
  formatRequirement: string;
  keyPoints: string[];
  avoidRedundancy: string[];
  promptTemplate: string;
}

// 邮件内容
export interface EmailContent {
  original: string;           // 原始内容
  polished?: string;          // 润色后内容
  subject?: string;           // 邮件主题
  scenario: EmailScenario;    // 邮件场景
  customRequirements?: string; // 额外要求
}

// 收件人信息
export interface Recipient {
  name: string;
  email: string;
  relationship?: string; // 与发件人的关系
}

// 邮件请求
export interface PolishRequest {
  content: EmailContent;
  recipients: Recipient[];
  userId: string;
  scenarioConfig?: EmailScenarioConfig;
  useKnowledgeBase?: boolean;
}

// 润色结果
export interface PolishResult {
  success: boolean;
  originalContent: string;
  polishedContent: string;
  polishTime: number; // 毫秒
  changes: {
    toneImproved: boolean;
    formatFixed: boolean;
    clarityImproved: boolean;
    lengthChanged: number; // 字数变化
  };
  analysis: {
    improvements: string[];
    suggestions: string[];
    compliance: {
      companyStandards: boolean;
      scenarioRequirements: boolean;
    };
  };
  metadata: {
    scenario: EmailScenario;
    model: string;
    timestamp: Date;
    promptUsed: string;
  };
}

// AI服务响应
export interface AIResponse {
  content: string;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  finishReason: string;
}

// 知识库文档
export interface KnowledgeDocument {
  id: string;
  name: string;
  type: 'standard' | 'template' | 'example' | 'regulation';
  content: string;
  tags: string[];
  relevanceScore?: number;
}

// Prompt模板
export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  scenario: EmailScenario;
  template: string;
  variables: {
    [key: string]: {
      description: string;
      required: boolean;
      defaultValue?: string;
    };
  };
  examples: Array<{
    input: string;
    output: string;
  }>;
}

// 错误类型
export interface ServiceError {
  code: string;
  message: string;
  details?: any;
  timestamp: Date;
}

// API响应格式
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: ServiceError;
  message?: string;
  timestamp: Date;
}

// 用户上下文
export interface UserContext {
  userId: string;
  email: string;
  department?: string;
  role?: string;
  communicationStyle?: string;
  preferences?: {
    tonePreference: 'formal' | 'casual' | 'balanced';
    lengthPreference: 'concise' | 'detailed' | 'balanced';
    formatPreference: 'traditional' | 'modern';
  };
}

// 邮件历史记录
export interface EmailHistory {
  id: string;
  userId: string;
  scenario: EmailScenario;
  originalContent: string;
  polishedContent: string;
  recipients: Recipient[];
  sentAt: Date;
  feedback?: {
    rating: number; // 1-5
    comments?: string;
    issues?: string[];
  };
}