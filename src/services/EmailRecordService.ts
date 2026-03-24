/**
 * 邮件记录业务服务层
 * 管理邮件记录、发送状态跟踪和邮件历史分析
 */

import { EmailRecord, EmailRecordStatus } from '@/db/entities/EmailRecord';
import { emailRecordRepository } from '@/db/repositories/EmailRecordRepository';
import { userRepository } from '@/db/repositories/UserRepository';
import { emailScenarioRepository } from '@/db/repositories/EmailScenarioRepository';
import { EmailService, EmailOptions, EmailSendResult } from './EmailService';
import { userService } from './UserService';
import { createLogger } from '@/utils/logger';
import { EmailScenario } from '@/types';

const logger = createLogger('EmailRecordService');

export interface CreateEmailRecordRequest {
  userId: string;
  scenarioId: number;
  scenarioType: EmailScenario;
  originalContent: string;
  polishedContent: string;
  subject: string;
  recipients: Array<{
    name: string;
    email: string;
    type?: 'to' | 'cc' | 'bcc';
  }>;
  metadata?: Record<string, any>;
  analysis?: {
    improvements: string[];
    suggestions: string[];
    qualityScore: number;
  };
}

export interface SendEmailRequest {
  recordId: string;
  userId: string;
  sendNow?: boolean;
  scheduleAt?: Date;
}

export interface EmailRecordWithDetails extends EmailRecord {
  user?: {
    id: string;
    email: string;
    displayName: string;
  };
  scenario?: {
    id: number;
    name: string;
    scenarioType: EmailScenario;
  };
  canRetry?: boolean;
  improvementRatio?: number;
}

export class EmailRecordService {
  private emailService: EmailService;
  
  constructor() {
    this.emailService = new EmailService();
  }
  
  /**
   * 创建邮件记录
   */
  async createEmailRecord(request: CreateEmailRecordRequest): Promise<EmailRecord> {
    try {
      logger.info('创建邮件记录', { 
        userId: request.userId, 
        scenarioType: request.scenarioType,
        recipientCount: request.recipients.length 
      });
      
      // 验证用户存在且有发送权限
      const user = await userRepository.findById(request.userId);
      if (!user) {
        throw new Error(`用户不存在: ${request.userId}`);
      }
      
      if (!user.hasPermission('canSendEmail')) {
        throw new Error('用户没有发送邮件的权限');
      }
      
      // 验证场景存在
      const scenario = await emailScenarioRepository.findById(request.scenarioId);
      if (!scenario) {
        throw new Error(`邮件场景不存在: ${request.scenarioId}`);
      }
      
      // 创建邮件记录实体
      const emailRecord = new EmailRecord({
        userId: request.userId,
        scenarioId: request.scenarioId,
        scenarioType: request.scenarioType,
        originalContent: request.originalContent,
        polishedContent: request.polishedContent,
        subject: request.subject,
        recipients: request.recipients,
        metadata: request.metadata || {},
        analysis: request.analysis
      });
      
      // 验证邮件记录数据
      const errors = emailRecord.validate();
      if (errors.length > 0) {
        throw new Error(`邮件记录数据无效: ${errors.join(', ')}`);
      }
      
      // 保存到数据库
      const savedRecord = await emailRecordRepository.create(emailRecord);
      logger.info('邮件记录创建成功', { recordId: savedRecord.id });
      
      return savedRecord;
    } catch (error) {
      logger.error('创建邮件记录失败:', error);
      throw error;
    }
  }
  
  /**
   * 获取邮件记录详情
   */
  async getEmailRecord(recordId: string, userId?: string): Promise<EmailRecordWithDetails | null> {
    try {
      const record = await emailRecordRepository.findById(recordId);
      if (!record) {
        return null;
      }
      
      // 检查权限：用户只能查看自己的记录，除非有特殊权限
      if (userId && record.userId !== userId) {
        const user = await userRepository.findById(userId);
        if (!user || !user.hasPermission('canManageTemplates')) {
          throw new Error('没有权限查看此邮件记录');
        }
      }
      
      // 获取用户信息
      const user = await userRepository.findById(record.userId);
      
      // 获取场景信息
      const scenario = await emailScenarioRepository.findById(record.scenarioId);
      
      const result: EmailRecordWithDetails = {
        ...record,
        user: user ? {
          id: user.id,
          email: user.email,
          displayName: user.displayName
        } : undefined,
        scenario: scenario ? {
          id: scenario.id,
          name: scenario.name,
          scenarioType: scenario.scenarioType
        } : undefined,
        canRetry: record.canRetry(),
        improvementRatio: record.getImprovementRatio()
      };
      
      return result;
    } catch (error) {
      logger.error('获取邮件记录详情失败:', { recordId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取用户的邮件记录
   */
  async getUserEmailRecords(
    userId: string, 
    options: {
      page?: number;
      pageSize?: number;
      scenarioId?: number;
      status?: EmailRecordStatus['status'];
      startDate?: Date;
      endDate?: Date;
    } = {}
  ): Promise<{
    records: EmailRecordWithDetails[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  }> {
    try {
      const { 
        page = 1, 
        pageSize = 20, 
        scenarioId, 
        status,
        startDate,
        endDate 
      } = options;
      
      // 首先获取所有符合条件的记录ID
      let query = 'SELECT id FROM email_records WHERE user_id = ?';
      const params: any[] = [userId];
      
      if (scenarioId) {
        query += ' AND scenario_id = ?';
        params.push(scenarioId);
      }
      
      if (status) {
        query += ' AND status = ?';
        params.push(status);
      }
      
      if (startDate) {
        query += ' AND created_at >= ?';
        params.push(startDate);
      }
      
      if (endDate) {
        query += ' AND created_at <= ?';
        params.push(endDate);
      }
      
      query += ' ORDER BY created_at DESC';
      
      // 分页
      const offset = (page - 1) * pageSize;
      query += ' LIMIT ? OFFSET ?';
      params.push(pageSize, offset);
      
      const rows = await emailRecordRepository.query(query, params);
      const recordIds = rows.map((row: any) => row.id);
      
      // 获取总数
      const countQuery = query.replace('SELECT id', 'SELECT COUNT(*) as total')
        .replace('ORDER BY created_at DESC LIMIT ? OFFSET ?', '');
      const countParams = params.slice(0, -2); // 移除LIMIT和OFFSET参数
      const countResult = await emailRecordRepository.query(countQuery, countParams);
      const total = countResult[0]?.total || 0;
      
      // 批量获取详情
      const records: EmailRecordWithDetails[] = [];
      for (const recordId of recordIds) {
        const record = await this.getEmailRecord(recordId, userId);
        if (record) {
          records.push(record);
        }
      }
      
      return {
        records,
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize)
      };
    } catch (error) {
      logger.error('获取用户邮件记录失败:', { userId, options, error: error.message });
      throw error;
    }
  }
  
  /**
   * 发送邮件
   */
  async sendEmail(request: SendEmailRequest): Promise<EmailSendResult> {
    const { recordId, userId, sendNow = true } = request;
    
    try {
      logger.info('发送邮件', { recordId, userId, sendNow });
      
      // 获取邮件记录
      const record = await this.getEmailRecord(recordId, userId);
      if (!record) {
        throw new Error(`邮件记录不存在: ${recordId}`);
      }
      
      // 检查权限
      if (record.userId !== userId) {
        const user = await userRepository.findById(userId);
        if (!user || !user.hasPermission('canManageTemplates')) {
          throw new Error('没有权限发送此邮件');
        }
      }
      
      // 检查记录状态
      if (record.status.status === 'sent') {
        throw new Error('邮件已发送，不能重复发送');
      }
      
      if (record.status.status === 'pending') {
        throw new Error('邮件正在发送中，请稍后再试');
      }
      
      // 如果是定时发送，更新状态并返回
      if (!sendNow && request.scheduleAt) {
        await emailRecordRepository.updateStatus(recordId, 'draft');
        logger.info('邮件已安排定时发送', { recordId, scheduleAt: request.scheduleAt });
        
        return {
          success: true,
          provider: 'scheduled',
          sentAt: new Date(),
          recipientCount: record.recipients.length,
          details: { scheduled: true, scheduleAt: request.scheduleAt }
        } as any;
      }
      
      // 标记为发送中
      await emailRecordRepository.markAsPending(recordId);
      
      // 准备邮件选项
      const emailOptions: EmailOptions = {
        from: {
          name: 'AI邮件润色助手',
          email: 'no-reply@company.com' // 应该从配置或用户信息中获取
        },
        to: record.recipients,
        subject: record.subject,
        text: record.polishedContent,
        html: this.convertToHtml(record.polishedContent)
      };
      
      // 发送邮件
      const sendResult = await this.emailService.send(emailOptions);
      
      // 根据发送结果更新记录状态
      if (sendResult.success) {
        await emailRecordRepository.markAsSent(recordId, sendResult.messageId);
        
        // 发送飞书通知
        try {
          await userService.sendPolishResultNotification(
            userId,
            {
              polishedContent: record.polishedContent,
              analysis: record.analysis,
              polishTime: Date.now() - record.createdAt.getTime()
            },
            record.subject
          );
        } catch (notificationError) {
          logger.warn('发送飞书通知失败:', notificationError.message);
        }
      } else {
        await emailRecordRepository.markAsFailed(recordId, sendResult.error || '发送失败');
      }
      
      logger.info('邮件发送完成', { 
        recordId, 
        success: sendResult.success,
        provider: sendResult.provider 
      });
      
      return sendResult;
    } catch (error) {
      logger.error('发送邮件失败:', { recordId, error: error.message });
      
      // 更新记录状态为失败
      try {
        await emailRecordRepository.markAsFailed(recordId, error.message);
      } catch (updateError) {
        logger.error('更新邮件记录状态失败:', updateError.message);
      }
      
      throw error;
    }
  }
  
  /**
   * 重试发送失败的邮件
   */
  async retryFailedEmail(recordId: string, userId: string): Promise<EmailSendResult> {
    try {
      const record = await this.getEmailRecord(recordId, userId);
      if (!record) {
        throw new Error(`邮件记录不存在: ${recordId}`);
      }
      
      if (!record.canRetry) {
        throw new Error('此邮件记录已达到最大重试次数');
      }
      
      return await this.sendEmail({ recordId, userId, sendNow: true });
    } catch (error) {
      logger.error('重试发送邮件失败:', { recordId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取用户邮件统计
   */
  async getUserEmailStats(userId: string): Promise<{
    totalEmails: number;
    sentEmails: number;
    failedEmails: number;
    draftEmails: number;
    avgImprovementRatio: number;
    mostUsedScenario?: EmailScenario;
    topRecipients: Array<{ email: string; count: number }>;
    weeklyActivity: Array<{ date: string; count: number }>;
  }> {
    try {
      // 使用Repository获取统计信息
      const stats = await emailRecordRepository.getUserStats(userId);
      
      // 获取热门收件人（简化实现）
      const topRecipients: Array<{ email: string; count: number }> = [];
      try {
        const records = await emailRecordRepository.findByUserId(userId, 100);
        const recipientCounts: Record<string, number> = {};
        
        records.forEach(record => {
          record.recipients.forEach(recipient => {
            const email = recipient.email;
            recipientCounts[email] = (recipientCounts[email] || 0) + 1;
          });
        });
        
        Object.entries(recipientCounts)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 5)
          .forEach(([email, count]) => {
            topRecipients.push({ email, count });
          });
      } catch (error) {
        logger.debug('获取热门收件人失败:', error.message);
      }
      
      // 获取每周活动（简化实现）
      const weeklyActivity: Array<{ date: string; count: number }> = [];
      try {
        const now = new Date();
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        
        const records = await emailRecordRepository.findByUserAndDateRange(
          userId, 
          weekAgo, 
          now
        );
        
        const dailyCounts: Record<string, number> = {};
        records.forEach(record => {
          const date = record.createdAt.toISOString().split('T')[0];
          dailyCounts[date] = (dailyCounts[date] || 0) + 1;
        });
        
        // 填充最近7天
        for (let i = 6; i >= 0; i--) {
          const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
          const dateStr = date.toISOString().split('T')[0];
          weeklyActivity.push({
            date: dateStr,
            count: dailyCounts[dateStr] || 0
          });
        }
      } catch (error) {
        logger.debug('获取每周活动失败:', error.message);
      }
      
      return {
        totalEmails: stats.totalEmails,
        sentEmails: stats.sentEmails,
        failedEmails: stats.failedEmails,
        draftEmails: stats.draftEmails,
        avgImprovementRatio: stats.avgImprovementRatio,
        mostUsedScenario: stats.mostUsedScenario,
        topRecipients,
        weeklyActivity
      };
    } catch (error) {
      logger.error('获取用户邮件统计失败:', { userId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取系统邮件统计
   */
  async getSystemEmailStats(): Promise<{
    totalEmails: number;
    sentEmails: number;
    failedEmails: number;
    pendingEmails: number;
    avgResponseTime: number;
    dailyVolume: Array<{ date: string; count: number }>;
    topScenarios: Array<{ scenarioId: number; scenarioType: EmailScenario; count: number }>;
    topUsers: Array<{ userId: string; email: string; count: number }>;
  }> {
    try {
      const stats = await emailRecordRepository.getSystemStats();
      const topScenarios = await emailRecordRepository.getTopScenarios(5);
      
      // 获取热门用户（简化实现）
      const topUsers: Array<{ userId: string; email: string; count: number }> = [];
      try {
        const topUsersQuery = `
          SELECT user_id, COUNT(*) as count
          FROM email_records
          GROUP BY user_id
          ORDER BY count DESC
          LIMIT 5
        `;
        const topUserResults = await emailRecordRepository.query(topUsersQuery);
        
        for (const result of topUserResults) {
          const user = await userRepository.findById(result.user_id);
          if (user) {
            topUsers.push({
              userId: user.id,
              email: user.email,
              count: result.count
            });
          }
        }
      } catch (error) {
        logger.debug('获取热门用户失败:', error.message);
      }
      
      return {
        totalEmails: stats.totalEmails,
        sentEmails: stats.sentEmails,
        failedEmails: stats.failedEmails,
        pendingEmails: stats.pendingEmails,
        avgResponseTime: stats.avgResponseTime,
        dailyVolume: stats.dailyVolume,
        topScenarios,
        topUsers
      };
    } catch (error) {
      logger.error('获取系统邮件统计失败:', error);
      throw error;
    }
  }
  
  /**
   * 搜索邮件记录
   */
  async searchEmailRecords(
    query: string,
    userId?: string,
    limit: number = 20
  ): Promise<EmailRecordWithDetails[]> {
    try {
      const records = await emailRecordRepository.search(query, userId, limit);
      
      const detailedRecords: EmailRecordWithDetails[] = [];
      for (const record of records) {
        const detailed = await this.getEmailRecord(record.id, userId);
        if (detailed) {
          detailedRecords.push(detailed);
        }
      }
      
      return detailedRecords;
    } catch (error) {
      logger.error('搜索邮件记录失败:', { query, userId, limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 归档旧记录
   */
  async archiveOldRecords(days: number = 90): Promise<number> {
    try {
      return await emailRecordRepository.archiveOldRecords(days);
    } catch (error) {
      logger.error('归档旧记录失败:', { days, error: error.message });
      throw error;
    }
  }
  
  /**
   * 将纯文本转换为简单HTML
   */
  private convertToHtml(text: string): string {
    // 简单的转换：保留换行符
    const html = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>')
      .replace(/\r/g, '');
    
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .email-content { max-width: 600px; margin: 0 auto; }
        </style>
      </head>
      <body>
        <div class="email-content">
          ${html}
        </div>
      </body>
      </html>
    `;
  }
  
  /**
   * 验证邮件服务状态
   */
  async validateEmailService(): Promise<boolean> {
    try {
      return await this.emailService.validate();
    } catch (error) {
      logger.error('邮件服务验证失败:', error);
      return false;
    }
  }
  
  /**
   * 获取服务状态
   */
  async getServiceStatus(): Promise<{
    emailService: boolean;
    totalRecords: number;
    pendingRecords: number;
    failedRecords: number;
    lastSentAt?: Date;
  }> {
    try {
      const emailServiceValid = await this.validateEmailService();
      const pendingRecords = await emailRecordRepository.findByStatus('pending', 1);
      const failedRecords = await emailRecordRepository.findByStatus('failed', 1);
      
      // 获取最后发送时间
      let lastSentAt: Date | undefined;
      try {
        const lastSentQuery = `
          SELECT MAX(sent_at) as last_sent FROM email_records WHERE status = 'sent'
        `;
        const result = await emailRecordRepository.query(lastSentQuery);
        if (result[0]?.last_sent) {
          lastSentAt = new Date(result[0].last_sent);
        }
      } catch (error) {
        logger.debug('获取最后发送时间失败:', error.message);
      }
      
      return {
        emailService: emailServiceValid,
        totalRecords: (await emailRecordRepository.count()) || 0,
        pendingRecords: pendingRecords.length,
        failedRecords: failedRecords.length,
        lastSentAt
      };
    } catch (error) {
      logger.error('获取邮件记录服务状态失败:', error);
      throw error;
    }
  }
}

// 导出单例实例
export const emailRecordService = new EmailRecordService();