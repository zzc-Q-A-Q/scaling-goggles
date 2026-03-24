/**
 * 邮件场景业务服务层
 * 管理邮件场景、Prompt模板和场景配置
 */

import { EmailScenarioEntity } from '@/db/entities/EmailScenario';
import { emailScenarioRepository } from '@/db/repositories/EmailScenarioRepository';
import { EmailScenario } from '@/types';
import { SCENARIO_PROMPTS, UNIVERSAL_PROMPT, EMERGENCY_PROMPTS } from '@/prompts';
import { createLogger } from '@/utils/logger';

const logger = createLogger('ScenarioService');

export interface ScenarioWithPrompt {
  scenario: EmailScenarioEntity;
  promptTemplate: string;
  examples?: string[];
  tips?: string[];
}

export interface ScenarioStats {
  scenarioId: number;
  scenarioType: EmailScenario;
  name: string;
  usageCount: number;
  avgImprovementRatio?: number;
  successRate?: number;
}

export class ScenarioService {
  /**
   * 获取所有邮件场景
   */
  async getAllScenarios(): Promise<EmailScenarioEntity[]> {
    try {
      return await emailScenarioRepository.findActive();
    } catch (error) {
      logger.error('获取所有邮件场景失败:', error);
      throw error;
    }
  }
  
  /**
   * 根据类型获取场景
   */
  async getScenarioByType(scenarioType: EmailScenario): Promise<ScenarioWithPrompt> {
    try {
      const scenario = await emailScenarioRepository.getOrCreateByType(scenarioType);
      const promptTemplate = await this.getPromptForScenario(scenarioType);
      
      return {
        scenario,
        promptTemplate,
        examples: scenario.examples || [],
        tips: this.generateScenarioTips(scenarioType)
      };
    } catch (error) {
      logger.error('根据类型获取场景失败:', { scenarioType, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取场景的Prompt模板
   */
  async getPromptForScenario(scenarioType: EmailScenario): Promise<string> {
    try {
      // 首先检查数据库中是否有自定义模板
      const scenario = await emailScenarioRepository.findByType(scenarioType);
      if (scenario && scenario.promptTemplate) {
        return scenario.promptTemplate;
      }
      
      // 使用默认的Prompt库
      const prompt = SCENARIO_PROMPTS[scenarioType];
      if (prompt) {
        return prompt;
      }
      
      // 回退到万能Prompt
      logger.warn(`场景 ${scenarioType} 没有找到对应的Prompt，使用万能Prompt`);
      return UNIVERSAL_PROMPT;
    } catch (error) {
      logger.error('获取场景Prompt失败:', { scenarioType, error: error.message });
      return UNIVERSAL_PROMPT; // 出错时返回万能Prompt
    }
  }
  
  /**
   * 获取应急Prompt
   */
  getEmergencyPrompt(promptId: string): string {
    const prompt = EMERGENCY_PROMPTS[promptId as keyof typeof EMERGENCY_PROMPTS];
    if (!prompt) {
      throw new Error(`未知的应急Prompt ID: ${promptId}`);
    }
    return prompt;
  }
  
  /**
   * 获取所有应急Prompt
   */
  getAllEmergencyPrompts(): Record<string, string> {
    return EMERGENCY_PROMPTS;
  }
  
  /**
   * 更新场景的Prompt模板
   */
  async updateScenarioPrompt(
    scenarioId: number, 
    promptTemplate: string,
    updaterUserId: string
  ): Promise<boolean> {
    try {
      // 验证更新者权限（这里简化处理，实际需要检查用户权限）
      logger.info('更新场景Prompt模板', { scenarioId, updaterUserId });
      
      return await emailScenarioRepository.updatePromptTemplate(scenarioId, promptTemplate);
    } catch (error) {
      logger.error('更新场景Prompt模板失败:', { scenarioId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 初始化默认场景
   */
  async initializeDefaultScenarios(): Promise<EmailScenarioEntity[]> {
    try {
      return await emailScenarioRepository.initializeDefaultScenarios();
    } catch (error) {
      logger.error('初始化默认场景失败:', error);
      throw error;
    }
  }
  
  /**
   * 搜索场景
   */
  async searchScenarios(query: string, limit: number = 10): Promise<EmailScenarioEntity[]> {
    try {
      return await emailScenarioRepository.search(query, limit);
    } catch (error) {
      logger.error('搜索场景失败:', { query, limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取场景统计信息
   */
  async getScenarioStats(): Promise<ScenarioStats[]> {
    try {
      const scenarios = await emailScenarioRepository.findAll();
      const stats: ScenarioStats[] = [];
      
      for (const scenario of scenarios) {
        // 这里需要集成EmailRecordRepository获取使用统计
        // 暂时使用模拟数据
        const usageCount = 0; // TODO: 从邮件记录统计
        const successRate = 0.85; // 模拟成功率
        
        stats.push({
          scenarioId: scenario.id,
          scenarioType: scenario.scenarioType,
          name: scenario.name,
          usageCount,
          successRate
        });
      }
      
      return stats;
    } catch (error) {
      logger.error('获取场景统计信息失败:', error);
      throw error;
    }
  }
  
  /**
   * 获取热门场景
   */
  async getTopScenarios(limit: number = 5): Promise<ScenarioStats[]> {
    try {
      const allStats = await this.getScenarioStats();
      return allStats
        .sort((a, b) => b.usageCount - a.usageCount)
        .slice(0, limit);
    } catch (error) {
      logger.error('获取热门场景失败:', { limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 批量更新场景
   */
  async batchUpdateScenarios(
    updates: Array<{ id: number; data: Partial<EmailScenarioEntity> }>,
    updaterUserId: string
  ): Promise<number> {
    try {
      logger.info('批量更新场景', { count: updates.length, updaterUserId });
      
      const scenarioData = updates.map(update => ({
        id: update.id,
        ...update.data
      }));
      
      return await emailScenarioRepository.batchUpdate(scenarioData);
    } catch (error) {
      logger.error('批量更新场景失败:', error);
      throw error;
    }
  }
  
  /**
   * 验证场景配置
   */
  validateScenarioConfig(scenario: Partial<EmailScenarioEntity>): string[] {
    const errors: string[] = [];
    
    if (scenario.name && scenario.name.length > 100) {
      errors.push('场景名称不能超过100个字符');
    }
    
    if (scenario.promptTemplate && scenario.promptTemplate.length > 5000) {
      errors.push('Prompt模板不能超过5000个字符');
    }
    
    if (scenario.scenarioType) {
      const validTypes = Object.values(EmailScenario);
      if (!validTypes.includes(scenario.scenarioType)) {
        errors.push(`无效的场景类型: ${scenario.scenarioType}`);
      }
    }
    
    return errors;
  }
  
  /**
   * 获取场景类型映射
   */
  async getScenarioTypeMap(): Promise<Record<EmailScenario, EmailScenarioEntity>> {
    return await emailScenarioRepository.getScenarioTypeMap();
  }
  
  /**
   * 生成场景使用提示
   */
  private generateScenarioTips(scenarioType: EmailScenario): string[] {
    const tips: Record<EmailScenario, string[]> = {
      [EmailScenario.FORMAL_BUSINESS]: [
        '使用正式称呼和敬语',
        '明确表达商务目的',
        '提供具体的行动项和时间节点',
        '保持专业和礼貌的语气'
      ],
      [EmailScenario.INTERNAL_COLLABORATION]: [
        '直接说明需求，避免冗余',
        '使用项目符号列举要点',
        '明确责任人和时间节点',
        '保持简洁高效'
      ],
      [EmailScenario.UPWARD_REPORTING]: [
        '使用谦逊得体的语气',
        '提供数据支撑和事实依据',
        '结构清晰：背景、现状、分析、建议',
        '明确请示事项'
      ],
      [EmailScenario.EXTERNAL_INVITATION]: [
        '表达诚恳和热情',
        '突出活动亮点和参与收益',
        '提供完整的活动详情',
        '包含明确的参与方式和联系方式'
      ],
      [EmailScenario.APOLOGY_EXPLANATION]: [
        '表达真诚的歉意',
        '承认具体错误，避免模糊',
        '提供具体的解决方案和补偿措施',
        '承诺预防措施，重建信任'
      ],
      [EmailScenario.FOLLOW_UP_REMINDER]: [
        '委婉不生硬，保持礼貌',
        '重申原定协议和当前状态',
        '明确阻碍问题和下一步行动',
        '体现合作精神'
      ]
    };
    
    return tips[scenarioType] || ['请根据具体情况调整邮件语气和内容'];
  }
  
  /**
   * 获取场景推荐收件人称呼
   */
  getScenarioRecipientGreeting(scenarioType: EmailScenario, recipientName?: string): string {
    const greetings: Record<EmailScenario, string> = {
      [EmailScenario.FORMAL_BUSINESS]: `尊敬的${recipientName || '客户'}：`,
      [EmailScenario.INTERNAL_COLLABORATION]: `${recipientName || '同事'}，你好：`,
      [EmailScenario.UPWARD_REPORTING]: `尊敬的${recipientName || '领导'}：`,
      [EmailScenario.EXTERNAL_INVITATION]: `尊敬的${recipientName || '嘉宾'}：`,
      [EmailScenario.APOLOGY_EXPLANATION]: `尊敬的${recipientName || '收件人'}：`,
      [EmailScenario.FOLLOW_UP_REMINDER]: `${recipientName || '您好'}：`
    };
    
    return greetings[scenarioType] || '您好：';
  }
  
  /**
   * 获取场景推荐落款
   */
  getScenarioSignature(scenarioType: EmailScenario, senderName?: string): string {
    const signatures: Record<EmailScenario, string> = {
      [EmailScenario.FORMAL_BUSINESS]: `此致\n敬礼！\n\n${senderName || '发件人'}`,
      [EmailScenario.INTERNAL_COLLABORATION]: `谢谢！\n\n${senderName || '发件人'}`,
      [EmailScenario.UPWARD_REPORTING]: `敬请审阅。\n\n${senderName || '下属'}`,
      [EmailScenario.EXTERNAL_INVITATION]: `期待您的参与！\n\n${senderName || '主办方'}`,
      [EmailScenario.APOLOGY_EXPLANATION]: `再次致歉。\n\n${senderName || '发件人'}`,
      [EmailScenario.FOLLOW_UP_REMINDER]: `感谢支持！\n\n${senderName || '发件人'}`
    };
    
    return signatures[scenarioType] || `祝好！\n\n${senderName || '发件人'}`;
  }
  
  /**
   * 获取服务状态
   */
  async getServiceStatus(): Promise<{
    totalScenarios: number;
    initialized: boolean;
    scenarioTypes: EmailScenario[];
    lastUpdated?: Date;
  }> {
    try {
      const scenarios = await emailScenarioRepository.findAll();
      const stats = await emailScenarioRepository.getStats();
      
      return {
        totalScenarios: scenarios.length,
        initialized: scenarios.length > 0,
        scenarioTypes: scenarios.map(s => s.scenarioType),
        lastUpdated: scenarios.length > 0 
          ? new Date(Math.max(...scenarios.map(s => s.createdAt.getTime())))
          : undefined
      };
    } catch (error) {
      logger.error('获取场景服务状态失败:', error);
      throw error;
    }
  }
}

// 导出单例实例
export const scenarioService = new ScenarioService();