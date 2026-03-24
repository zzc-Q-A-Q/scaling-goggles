/**
 * 邮件场景实体
 */

import { BaseEntity } from './BaseEntity';
import { EmailScenario as EmailScenarioEnum } from '@/types';

export class EmailScenarioEntity extends BaseEntity {
  // 注意：基类中id是string，但这里应该是number
  id: number = 0;
  
  scenarioType: EmailScenarioEnum = EmailScenarioEnum.FORMAL_BUSINESS;
  name: string = '';
  description: string = '';
  promptTemplate: string = '';
  toneRequirement: string = '';
  formatRequirement: string = '';
  keyPoints: string = '';
  
  // 额外字段
  examples: string[] = [];
  tags: string[] = [];
  isActive: boolean = true;
  
  constructor(data?: Partial<EmailScenarioEntity>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    // 对于新场景，id为0（由数据库分配）
    if (this.id === 0) {
      // 使用临时ID，实际插入后由数据库生成
      this.id = 0;
    }
    // 场景类型作为字符串ID
    if (!this.id && this.scenarioType) {
      // 使用枚举值的哈希作为临时ID
      this.id = this.hashString(this.scenarioType);
    }
  }
  
  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash);
  }
  
  getTableName(): string {
    return 'email_scenarios';
  }
  
  getCreateTableSQL(): string {
    return `CREATE TABLE email_scenarios (
  id INT PRIMARY KEY AUTO_INCREMENT,
  scenario_type VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  prompt_template TEXT NOT NULL,
  tone_requirement TEXT,
  format_requirement TEXT,
  key_points TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`;
  }
  
  toRow(): Record<string, any> {
    return {
      id: this.id || undefined, // 0会被忽略，由数据库自增
      scenario_type: this.scenarioType,
      name: this.name,
      description: this.description,
      prompt_template: this.promptTemplate,
      tone_requirement: this.toneRequirement,
      format_requirement: this.formatRequirement,
      key_points: this.keyPoints,
      created_at: this.createdAt
    };
  }
  
  fromRow(row: Record<string, any>): this {
    this.id = row.id;
    this.scenarioType = row.scenario_type as EmailScenarioEnum;
    this.name = row.name;
    this.description = row.description || '';
    this.promptTemplate = row.prompt_template;
    this.toneRequirement = row.tone_requirement || '';
    this.formatRequirement = row.format_requirement || '';
    this.keyPoints = row.key_points || '';
    
    this.createdAt = new Date(row.created_at);
    this.updatedAt = new Date(row.created_at); // 此表没有updated_at字段
    
    return this;
  }
  
  validate(): string[] {
    const errors: string[] = [];
    
    if (!this.scenarioType) {
      errors.push('场景类型不能为空');
    }
    
    if (!this.name) {
      errors.push('场景名称不能为空');
    } else if (this.name.length > 100) {
      errors.push('场景名称不能超过100个字符');
    }
    
    if (!this.promptTemplate) {
      errors.push('Prompt模板不能为空');
    }
    
    // 验证场景类型是否有效
    const validTypes = Object.values(EmailScenarioEnum);
    if (!validTypes.includes(this.scenarioType)) {
      errors.push(`无效的场景类型: ${this.scenarioType}`);
    }
    
    return errors;
  }
  
  /**
   * 获取场景的默认配置
   */
  static getDefaultScenarios(): EmailScenarioEntity[] {
    return [
      new EmailScenarioEntity({
        scenarioType: EmailScenarioEnum.FORMAL_BUSINESS,
        name: '正式商务沟通',
        description: '给客户、合作方的正式邮件，要求专业严谨、逻辑清晰、格式规范',
        promptTemplate: '商务沟通模板',
        toneRequirement: '专业严谨、尊重礼貌、体现商务礼仪',
        formatRequirement: '标准商务邮件格式（称谓、敬语、正文、落款）',
        keyPoints: '突出核心需求、明确行动项、体现价值主张'
      }),
      new EmailScenarioEntity({
        scenarioType: EmailScenarioEnum.INTERNAL_COLLABORATION,
        name: '内部工作对接',
        description: '同事、跨部门的日常工作沟通，要求简洁高效、表达直白、无冗余',
        promptTemplate: '内部协作模板',
        toneRequirement: '简洁高效、直接明了、无冗余客套',
        formatRequirement: '简明扼要的标题、项目符号列举要点',
        keyPoints: '清晰说明需求、明确时间节点和责任人'
      }),
      new EmailScenarioEntity({
        scenarioType: EmailScenarioEnum.UPWARD_REPORTING,
        name: '向上汇报/请示',
        description: '给领导的汇报、请示邮件，要求谦逊得体、数据支撑、事项清晰',
        promptTemplate: '向上汇报模板',
        toneRequirement: '谦逊得体、尊重礼貌、体现职业素养',
        formatRequirement: '清晰的结构（背景、现状、分析、建议、请示）',
        keyPoints: '突出关键成果或问题、提供数据支撑、明确请示事项'
      }),
      new EmailScenarioEntity({
        scenarioType: EmailScenarioEnum.EXTERNAL_INVITATION,
        name: '对外邀约/邀请',
        description: '邀请嘉宾、讲师、合作方，要求诚恳礼貌、信息完整、突出吸引力',
        promptTemplate: '对外邀请模板',
        toneRequirement: '诚恳礼貌、热情友好、体现尊重',
        formatRequirement: '正式的邀请函格式、关键信息清晰醒目',
        keyPoints: '突出活动亮点、明确参与收益、提供后勤详情'
      }),
      new EmailScenarioEntity({
        scenarioType: EmailScenarioEnum.APOLOGY_EXPLANATION,
        name: '致歉/解释类邮件',
        description: '道歉、解释情况的邮件，要求真诚负责、方案具体、避免推诿',
        promptTemplate: '致歉解释模板',
        toneRequirement: '真诚负责、谦逊诚恳、体现担当',
        formatRequirement: '清晰的问题描述、具体的解决方案、明确的后续计划',
        keyPoints: '承认具体错误、提供解决方案和补偿措施、承诺预防措施'
      }),
      new EmailScenarioEntity({
        scenarioType: EmailScenarioEnum.FOLLOW_UP_REMINDER,
        name: '跟进/催办类邮件',
        description: '跟进进度、催办事宜的邮件，要求委婉不生硬、节点明确、诉求清晰',
        promptTemplate: '跟进催办模板',
        toneRequirement: '委婉不生硬、礼貌坚定、体现合作精神',
        formatRequirement: '清晰的跟进事项列表、明确的时间节点',
        keyPoints: '重申原定协议和当前状态、明确阻碍问题、提出下一步行动'
      })
    ];
  }
  
  /**
   * 根据类型获取默认场景
   */
  static getByType(scenarioType: EmailScenarioEnum): EmailScenarioEntity | undefined {
    return this.getDefaultScenarios().find(s => s.scenarioType === scenarioType);
  }
  
  /**
   * 转换为API响应格式
   */
  toResponse(): any {
    return {
      id: this.id,
      scenarioType: this.scenarioType,
      name: this.name,
      description: this.description,
      toneRequirement: this.toneRequirement,
      formatRequirement: this.formatRequirement,
      keyPoints: this.keyPoints,
      isActive: this.isActive,
      examples: this.examples,
      tags: this.tags,
      createdAt: this.createdAt.toISOString()
    };
  }
}