/**
 * 邮件控制器
 * 处理邮件润色、发送和记录相关的REST API
 */

import { Request, Response } from 'express';
import { emailRecordService } from '@/services/EmailRecordService';
import { PolishEngine } from '@/services/PolishEngine';
import { KnowledgeBaseService } from '@/services/KnowledgeBaseService';
import { EmailScenario } from '@/types';
import { createLogger } from '@/utils/logger';

const logger = createLogger('EmailController');

export class EmailController {
  private polishEngine: PolishEngine;
  private knowledgeBaseService: KnowledgeBaseService;
  
  constructor() {
    this.knowledgeBaseService = new KnowledgeBaseService({
      storageType: 'filesystem'
    });
    this.polishEngine = new PolishEngine({
      aiService: null as any, // 将在initialize中设置
      knowledgeBaseService: this.knowledgeBaseService,
      enableKnowledgeBase: true
    });
    
    // 初始化知识库
    this.initializeKnowledgeBase();
  }
  
  private async initializeKnowledgeBase(): Promise<void> {
    try {
      await this.knowledgeBaseService.initialize();
      logger.info('知识库初始化完成');
    } catch (error) {
      logger.error('知识库初始化失败:', error);
    }
  }
  
  /**
   * 润色邮件
   */
  async polishEmail(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { 
        content, 
        scenario, 
        recipients = [],
        additionalRequirements,
        enableKnowledgeBase = true
      } = req.body;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: '邮件内容不能为空' });
        return;
      }
      
      if (!scenario || !Object.values(EmailScenario).includes(scenario)) {
        res.status(400).json({ 
          error: '无效的邮件场景',
          validScenarios: Object.values(EmailScenario) 
        });
        return;
      }
      
      logger.info('开始润色邮件', { 
        userId, 
        scenario,
        contentLength: content.length,
        recipientCount: recipients.length 
      });
      
      // 调用润色引擎
      const polishResult = await this.polishEngine.polishEmail({
        content: {
          original: content,
          scenario: scenario as EmailScenario
        },
        recipients: recipients.map((r: any) => ({
          name: r.name || '',
          email: r.email || '',
          relationship: r.relationship || 'unknown'
        })),
        userId,
        additionalRequirements,
        enableKnowledgeBase
      });
      
      logger.info('邮件润色完成', { 
        userId, 
        scenario,
        polishTime: polishResult.polishTime,
        qualityScore: polishResult.analysis?.qualityScore 
      });
      
      res.json({
        success: true,
        data: polishResult,
        message: '邮件润色完成'
      });
    } catch (error) {
      logger.error('邮件润色失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '邮件润色失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 二次优化邮件
   */
  async repolishEmail(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { 
        content, 
        emergencyPromptId,
        additionalRequirements 
      } = req.body;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: '邮件内容不能为空' });
        return;
      }
      
      if (!emergencyPromptId) {
        res.status(400).json({ error: '应急Prompt ID不能为空' });
        return;
      }
      
      logger.info('开始二次优化邮件', { 
        userId, 
        emergencyPromptId,
        contentLength: content.length 
      });
      
      const repolishResult = await this.polishEngine.repolishEmail(
        content,
        emergencyPromptId,
        additionalRequirements
      );
      
      logger.info('邮件二次优化完成', { 
        userId, 
        emergencyPromptId,
        polishTime: repolishResult.polishTime 
      });
      
      res.json({
        success: true,
        data: repolishResult,
        message: '邮件二次优化完成'
      });
    } catch (error) {
      logger.error('邮件二次优化失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '邮件二次优化失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 创建邮件记录
   */
  async createEmailRecord(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const request = req.body;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 验证请求数据
      if (!request.originalContent || !request.polishedContent) {
        res.status(400).json({ error: '邮件内容不能为空' });
        return;
      }
      
      if (!request.scenarioId && !request.scenarioType) {
        res.status(400).json({ error: '邮件场景不能为空' });
        return;
      }
      
      if (!request.recipients || !Array.isArray(request.recipients) || request.recipients.length === 0) {
        res.status(400).json({ error: '收件人不能为空' });
        return;
      }
      
      // 确保请求中包含用户ID
      const createRequest = {
        ...request,
        userId
      };
      
      const emailRecord = await emailRecordService.createEmailRecord(createRequest);
      
      res.json({
        success: true,
        data: emailRecord.toResponse(),
        message: '邮件记录创建成功'
      });
    } catch (error) {
      logger.error('创建邮件记录失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '创建邮件记录失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 发送邮件
   */
  async sendEmail(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { recordId, sendNow = true, scheduleAt } = req.body;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      if (!recordId) {
        res.status(400).json({ error: '邮件记录ID不能为空' });
        return;
      }
      
      const sendResult = await emailRecordService.sendEmail({
        recordId,
        userId,
        sendNow,
        scheduleAt: scheduleAt ? new Date(scheduleAt) : undefined
      });
      
      res.json({
        success: true,
        data: sendResult,
        message: sendNow ? '邮件发送请求已提交' : '邮件已安排定时发送'
      });
    } catch (error) {
      logger.error('发送邮件失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '发送邮件失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 重试发送失败的邮件
   */
  async retryFailedEmail(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { recordId } = req.params;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      if (!recordId) {
        res.status(400).json({ error: '邮件记录ID不能为空' });
        return;
      }
      
      const sendResult = await emailRecordService.retryFailedEmail(recordId, userId);
      
      res.json({
        success: true,
        data: sendResult,
        message: '邮件重试发送请求已提交'
      });
    } catch (error) {
      logger.error('重试发送邮件失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '重试发送邮件失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取邮件记录详情
   */
  async getEmailRecord(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { recordId } = req.params;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      if (!recordId) {
        res.status(400).json({ error: '邮件记录ID不能为空' });
        return;
      }
      
      const emailRecord = await emailRecordService.getEmailRecord(recordId, userId);
      
      if (!emailRecord) {
        res.status(404).json({ error: '邮件记录不存在' });
        return;
      }
      
      res.json({
        success: true,
        data: emailRecord
      });
    } catch (error) {
      logger.error('获取邮件记录详情失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取邮件记录详情失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取用户的邮件记录
   */
  async getUserEmailRecords(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { 
        page = 1, 
        pageSize = 20,
        scenarioId,
        status,
        startDate,
        endDate
      } = req.query;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      const result = await emailRecordService.getUserEmailRecords(userId, {
        page: parseInt(page as string) || 1,
        pageSize: parseInt(pageSize as string) || 20,
        scenarioId: scenarioId ? parseInt(scenarioId as string) : undefined,
        status: status as any,
        startDate: startDate ? new Date(startDate as string) : undefined,
        endDate: endDate ? new Date(endDate as string) : undefined
      });
      
      res.json({
        success: true,
        data: result.records,
        pagination: {
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          totalPages: result.totalPages
        }
      });
    } catch (error) {
      logger.error('获取用户邮件记录失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取用户邮件记录失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取用户邮件统计
   */
  async getUserEmailStats(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const targetUserId = req.params.userId || userId;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 只能查看自己的统计，除非是管理员
      // 简化处理：暂时允许查看
      
      const stats = await emailRecordService.getUserEmailStats(targetUserId);
      
      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      logger.error('获取用户邮件统计失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取用户邮件统计失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取系统邮件统计（管理员）
   */
  async getSystemEmailStats(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 检查权限（简化处理）
      
      const stats = await emailRecordService.getSystemEmailStats();
      
      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      logger.error('获取系统邮件统计失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取系统邮件统计失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 搜索邮件记录
   */
  async searchEmailRecords(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { query, limit = 20 } = req.query;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      if (!query || typeof query !== 'string' || query.trim().length === 0) {
        res.status(400).json({ error: '搜索查询不能为空' });
        return;
      }
      
      const records = await emailRecordService.searchEmailRecords(
        query,
        userId,
        parseInt(limit as string) || 20
      );
      
      res.json({
        success: true,
        data: records,
        total: records.length
      });
    } catch (error) {
      logger.error('搜索邮件记录失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '搜索邮件记录失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 查询知识库
   */
  async queryKnowledgeBase(req: Request, res: Response): Promise<void> {
    try {
      const { query, scenario, limit = 5 } = req.query;
      
      if (!query || typeof query !== 'string' || query.trim().length === 0) {
        res.status(400).json({ error: '查询内容不能为空' });
        return;
      }
      
      const results = await this.knowledgeBaseService.search(
        query,
        scenario as EmailScenario,
        parseInt(limit as string) || 5
      );
      
      res.json({
        success: true,
        data: results
      });
    } catch (error) {
      logger.error('查询知识库失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '查询知识库失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取邮件服务状态
   */
  async getEmailServiceStatus(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 检查权限（简化处理）
      
      const status = await emailRecordService.getServiceStatus();
      
      res.json({
        success: true,
        data: status
      });
    } catch (error) {
      logger.error('获取邮件服务状态失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取邮件服务状态失败',
        details: error.message 
      });
    }
  }
}

// 导出单例实例
export const emailController = new EmailController();