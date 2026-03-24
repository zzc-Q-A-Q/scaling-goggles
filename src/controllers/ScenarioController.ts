/**
 * 邮件场景控制器
 * 处理邮件场景相关的REST API
 */

import { Request, Response } from 'express';
import { scenarioService } from '@/services/ScenarioService';
import { EmailScenario } from '@/types';
import { createLogger } from '@/utils/logger';

const logger = createLogger('ScenarioController');

export class ScenarioController {
  /**
   * 获取所有邮件场景
   */
  async getAllScenarios(req: Request, res: Response): Promise<void> {
    try {
      const scenarios = await scenarioService.getAllScenarios();
      
      res.json({
        success: true,
        data: scenarios.map(scenario => scenario.toResponse()),
        total: scenarios.length
      });
    } catch (error) {
      logger.error('获取所有邮件场景失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取邮件场景失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取场景详情（包含Prompt模板）
   */
  async getScenarioByType(req: Request, res: Response): Promise<void> {
    try {
      const { scenarioType } = req.params;
      
      if (!scenarioType || !Object.values(EmailScenario).includes(scenarioType as EmailScenario)) {
        res.status(400).json({ 
          success: false, 
          error: '无效的场景类型',
          validTypes: Object.values(EmailScenario) 
        });
        return;
      }
      
      const scenarioWithPrompt = await scenarioService.getScenarioByType(scenarioType as EmailScenario);
      
      res.json({
        success: true,
        data: scenarioWithPrompt
      });
    } catch (error) {
      logger.error('获取场景详情失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取场景详情失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取应急Prompt
   */
  async getEmergencyPrompt(req: Request, res: Response): Promise<void> {
    try {
      const { promptId } = req.params;
      
      if (!promptId) {
        // 返回所有应急Prompt
        const allPrompts = scenarioService.getAllEmergencyPrompts();
        
        res.json({
          success: true,
          data: allPrompts
        });
        return;
      }
      
      const prompt = scenarioService.getEmergencyPrompt(promptId);
      
      res.json({
        success: true,
        data: {
          promptId,
          prompt
        }
      });
    } catch (error) {
      logger.error('获取应急Prompt失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取应急Prompt失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 更新场景Prompt模板（管理员）
   */
  async updateScenarioPrompt(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { scenarioId } = req.params;
      const { promptTemplate } = req.body;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      if (!promptTemplate || typeof promptTemplate !== 'string') {
        res.status(400).json({ error: '无效的Prompt模板' });
        return;
      }
      
      const success = await scenarioService.updateScenarioPrompt(
        parseInt(scenarioId), 
        promptTemplate, 
        userId
      );
      
      if (!success) {
        res.status(400).json({ 
          success: false, 
          error: '更新Prompt模板失败' 
        });
        return;
      }
      
      res.json({
        success: true,
        message: 'Prompt模板更新成功'
      });
    } catch (error) {
      logger.error('更新场景Prompt模板失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '更新Prompt模板失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 初始化默认场景（管理员）
   */
  async initializeDefaultScenarios(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 检查权限
      // 注意：这里应该检查用户是否有管理权限
      // 简化处理：暂时允许任何认证用户初始化
      
      const scenarios = await scenarioService.initializeDefaultScenarios();
      
      res.json({
        success: true,
        data: scenarios.map(scenario => scenario.toResponse()),
        message: `成功初始化 ${scenarios.length} 个默认场景`,
        total: scenarios.length
      });
    } catch (error) {
      logger.error('初始化默认场景失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '初始化默认场景失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 搜索场景
   */
  async searchScenarios(req: Request, res: Response): Promise<void> {
    try {
      const { query, limit = 10 } = req.query;
      
      if (!query || typeof query !== 'string' || query.trim().length === 0) {
        res.status(400).json({ error: '搜索查询不能为空' });
        return;
      }
      
      const scenarios = await scenarioService.searchScenarios(
        query, 
        parseInt(limit as string) || 10
      );
      
      res.json({
        success: true,
        data: scenarios.map(scenario => scenario.toResponse()),
        total: scenarios.length
      });
    } catch (error) {
      logger.error('搜索场景失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '搜索场景失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取场景统计信息
   */
  async getScenarioStats(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 检查权限（简化处理）
      
      const stats = await scenarioService.getScenarioStats();
      
      res.json({
        success: true,
        data: stats,
        total: stats.length
      });
    } catch (error) {
      logger.error('获取场景统计信息失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取场景统计信息失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取热门场景
   */
  async getTopScenarios(req: Request, res: Response): Promise<void> {
    try {
      const { limit = 5 } = req.query;
      
      const topScenarios = await scenarioService.getTopScenarios(
        parseInt(limit as string) || 5
      );
      
      res.json({
        success: true,
        data: topScenarios,
        total: topScenarios.length
      });
    } catch (error) {
      logger.error('获取热门场景失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取热门场景失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 批量更新场景（管理员）
   */
  async batchUpdateScenarios(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { updates } = req.body;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      if (!Array.isArray(updates) || updates.length === 0) {
        res.status(400).json({ error: '无效的更新数据' });
        return;
      }
      
      // 验证每个更新项
      const validUpdates = [];
      for (const update of updates) {
        if (!update.id || !update.data) {
          continue;
        }
        
        const errors = scenarioService.validateScenarioConfig(update.data);
        if (errors.length === 0) {
          validUpdates.push(update);
        } else {
          logger.warn('跳过无效的场景配置:', { id: update.id, errors });
        }
      }
      
      if (validUpdates.length === 0) {
        res.status(400).json({ error: '没有有效的更新数据' });
        return;
      }
      
      const updatedCount = await scenarioService.batchUpdateScenarios(
        validUpdates, 
        userId
      );
      
      res.json({
        success: true,
        data: {
          requested: updates.length,
          valid: validUpdates.length,
          updated: updatedCount
        },
        message: `成功更新 ${updatedCount} 个场景`
      });
    } catch (error) {
      logger.error('批量更新场景失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '批量更新场景失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取场景类型映射
   */
  async getScenarioTypeMap(req: Request, res: Response): Promise<void> {
    try {
      const typeMap = await scenarioService.getScenarioTypeMap();
      
      res.json({
        success: true,
        data: typeMap
      });
    } catch (error) {
      logger.error('获取场景类型映射失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取场景类型映射失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取场景推荐称呼和落款
   */
  async getScenarioGreetings(req: Request, res: Response): Promise<void> {
    try {
      const { scenarioType, recipientName, senderName } = req.query;
      
      if (!scenarioType || !Object.values(EmailScenario).includes(scenarioType as EmailScenario)) {
        res.status(400).json({ 
          success: false, 
          error: '无效的场景类型',
          validTypes: Object.values(EmailScenario) 
        });
        return;
      }
      
      const greeting = scenarioService.getScenarioRecipientGreeting(
        scenarioType as EmailScenario,
        recipientName as string
      );
      
      const signature = scenarioService.getScenarioSignature(
        scenarioType as EmailScenario,
        senderName as string
      );
      
      res.json({
        success: true,
        data: {
          scenarioType,
          greeting,
          signature,
          recipientName: recipientName || '未指定',
          senderName: senderName || '未指定'
        }
      });
    } catch (error) {
      logger.error('获取场景推荐称呼失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取场景推荐称呼失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取场景服务状态
   */
  async getServiceStatus(req: Request, res: Response): Promise<void> {
    try {
      const status = await scenarioService.getServiceStatus();
      
      res.json({
        success: true,
        data: status
      });
    } catch (error) {
      logger.error('获取场景服务状态失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取场景服务状态失败',
        details: error.message 
      });
    }
  }
}

// 导出单例实例
export const scenarioController = new ScenarioController();