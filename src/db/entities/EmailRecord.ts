/**
 * 邮件记录实体
 */

import { BaseEntity } from './BaseEntity';
import crypto from 'crypto';
import { EmailScenario } from '@/types';

export interface EmailRecipient {
  name: string;
  email: string;
  type?: 'to' | 'cc' | 'bcc';
}

export interface EmailRecordStatus {
  status: 'draft' | 'sent' | 'failed' | 'pending';
  errorMessage?: string;
  sentAt?: Date;
  retryCount?: number;
}

export class EmailRecord extends BaseEntity {
  userId: string = '';
  scenarioId: number = 0;
  scenarioType: EmailScenario = EmailScenario.FORMAL_BUSINESS;
  
  // 邮件内容
  originalContent: string = '';
  polishedContent: string = '';
  subject: string = '';
  
  // 收件人
  recipients: EmailRecipient[] = [];
  
  // 状态
  status: EmailRecordStatus = {
    status: 'draft',
    retryCount: 0
  };
  
  // 元数据
  metadata: Record<string, any> = {};
  
  // 分析结果
  analysis?: {
    improvements: string[];
    suggestions: string[];
    qualityScore: number;
  };
  
  constructor(data?: Partial<EmailRecord>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    if (!this.id) {
      this.id = crypto.randomUUID();
    }
  }
  
  getTableName(): string {
    return 'email_records';
  }
  
  getCreateTableSQL(): string {
    return `CREATE TABLE email_records (
  id VARCHAR(36) PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  scenario_id INT NOT NULL,
  original_content TEXT NOT NULL,
  polished_content TEXT NOT NULL,
  recipient_emails JSON NOT NULL,
  status ENUM('draft', 'sent', 'failed') DEFAULT 'draft',
  sent_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (scenario_id) REFERENCES email_scenarios(id)
);`;
  }
  
  toRow(): Record<string, any> {
    const statusValue = this.status.status === 'pending' ? 'draft' : this.status.status;
    
    return {
      id: this.id,
      user_id: this.userId,
      scenario_id: this.scenarioId,
      original_content: this.originalContent,
      polished_content: this.polishedContent,
      recipient_emails: JSON.stringify(this.recipients),
      status: statusValue,
      sent_at: this.status.sentAt || null,
      created_at: this.createdAt
    };
  }
  
  fromRow(row: Record<string, any>): this {
    this.id = row.id;
    this.userId = row.user_id;
    this.scenarioId = row.scenario_id;
    this.originalContent = row.original_content;
    this.polishedContent = row.polished_content;
    
    try {
      this.recipients = row.recipient_emails ? JSON.parse(row.recipient_emails) : [];
    } catch (error) {
      this.recipients = [];
    }
    
    this.status = {
      status: row.status || 'draft',
      sentAt: row.sent_at ? new Date(row.sent_at) : undefined
    };
    
    this.createdAt = new Date(row.created_at);
    this.updatedAt = new Date(row.created_at); // 此表没有updated_at字段
    
    return this;
  }
  
  validate(): string[] {
    const errors = super.validate();
    
    if (!this.userId) {
      errors.push('用户ID不能为空');
    }
    
    if (!this.scenarioId && !this.scenarioType) {
      errors.push('场景ID或类型不能为空');
    }
    
    if (!this.originalContent) {
      errors.push('原始内容不能为空');
    }
    
    if (!this.polishedContent) {
      errors.push('润色后内容不能为空');
    }
    
    if (this.recipients.length === 0) {
      errors.push('至少需要一个收件人');
    } else {
      this.recipients.forEach((recipient, index) => {
        if (!recipient.email) {
          errors.push(`收件人 ${index + 1} 邮箱不能为空`);
        } else if (!this.isValidEmail(recipient.email)) {
          errors.push(`收件人 ${index + 1} 邮箱格式无效`);
        }
      });
    }
    
    return errors;
  }
  
  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
  
  /**
   * 标记为发送中
   */
  markAsPending(): void {
    this.status.status = 'pending';
    this.status.retryCount = (this.status.retryCount || 0) + 1;
    this.updateTimestamps();
  }
  
  /**
   * 标记为已发送
   */
  markAsSent(messageId?: string): void {
    this.status.status = 'sent';
    this.status.sentAt = new Date();
    if (messageId) {
      this.metadata.messageId = messageId;
    }
    this.updateTimestamps();
  }
  
  /**
   * 标记为发送失败
   */
  markAsFailed(errorMessage: string): void {
    this.status.status = 'failed';
    this.status.errorMessage = errorMessage;
    this.updateTimestamps();
  }
  
  /**
   * 检查是否可重试发送
   */
  canRetry(): boolean {
    const maxRetries = 3;
    return this.status.status === 'failed' && 
           (this.status.retryCount || 0) < maxRetries;
  }
  
  /**
   * 获取主要收件人（第一个to类型的收件人）
   */
  getPrimaryRecipient(): EmailRecipient | null {
    const toRecipients = this.recipients.filter(r => !r.type || r.type === 'to');
    return toRecipients.length > 0 ? toRecipients[0] : null;
  }
  
  /**
   * 获取所有收件人邮箱
   */
  getAllRecipientEmails(): string[] {
    return this.recipients.map(r => r.email);
  }
  
  /**
   * 添加分析结果
   */
  setAnalysis(analysis: {
    improvements: string[];
    suggestions: string[];
    qualityScore: number;
  }): void {
    this.analysis = analysis;
  }
  
  /**
   * 计算润色改进比例
   */
  getImprovementRatio(): number {
    if (!this.originalContent || !this.polishedContent) {
      return 0;
    }
    
    const originalLength = this.originalContent.length;
    const polishedLength = this.polishedContent.length;
    
    if (originalLength === 0) {
      return polishedLength > 0 ? 100 : 0;
    }
    
    return Math.round((polishedLength - originalLength) / originalLength * 100);
  }
  
  /**
   * 转换为API响应格式
   */
  toResponse(): any {
    const primaryRecipient = this.getPrimaryRecipient();
    
    return {
      id: this.id,
      userId: this.userId,
      scenarioId: this.scenarioId,
      scenarioType: this.scenarioType,
      
      // 邮件内容
      subject: this.subject,
      originalContent: this.originalContent,
      polishedContent: this.polishedContent,
      improvementRatio: this.getImprovementRatio(),
      
      // 收件人
      recipients: this.recipients,
      primaryRecipient: primaryRecipient,
      recipientCount: this.recipients.length,
      
      // 状态
      status: this.status.status,
      sentAt: this.status.sentAt?.toISOString(),
      errorMessage: this.status.errorMessage,
      canRetry: this.canRetry(),
      
      // 分析结果
      analysis: this.analysis,
      
      // 元数据
      createdAt: this.createdAt.toISOString(),
      metadata: this.metadata
    };
  }
}