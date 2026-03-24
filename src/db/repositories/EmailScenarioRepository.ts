/**
 * 邮件场景数据访问层
 */

import { BaseRepository } from './BaseRepository';
import { EmailScenarioEntity } from '../entities/EmailScenario';
import { EmailScenario } from '@/types';
import { DatabaseManager } from '../config';
import { createLogger } from '@/utils/logger';

const logger = createLogger('EmailScenarioRepository');

export class EmailScenarioRepository extends BaseRepository<EmailScenarioEntity> {
  protected tableName = 'email_scenarios';
  protected primaryKey = 'id';
  
  protected rowToEntity(row: any): EmailScenarioEntity {
    const scenario = new EmailScenarioEntity();
    return scenario.fromRow(row);
  }
  
  protected entityToRow(entity: EmailScenarioEntity): Record<string, any> {
    return entity.toRow();
  }
  
  /**
   * 根据场景类型查找场景
   */
  async findByType(scenarioType: EmailScenario): Promise<EmailScenarioEntity | null> {
    try {
      const rows = await DatabaseManager.query(
        'SELECT * FROM email_scenarios WHERE scenario_type = ?',
        [scenarioType]
      );
      
      if (rows.length === 0) {
        return null;
      }
      
      return this.rowToEntity(rows[0]);
    } catch (error) {
      logger.error('根据场景类型查找场景失败:', { scenarioType, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取所有激活的场景
   */
  async findActive(): Promise<EmailScenarioEntity[]> {
    try {
      // 注意：表中没有is_active字段，我们返回所有场景
      const rows = await DatabaseManager.query(
        'SELECT * FROM email_scenarios ORDER BY id'
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('获取激活场景失败:', { error: error.message });
      throw error;
    }
  }
  
  /**
   * 初始化默认场景（如果表中没有数据）
   */
  async initializeDefaultScenarios(): Promise<EmailScenarioEntity[]> {
    try {
      // 检查是否已有场景
      const existingCount = await this.count();
      if (existingCount > 0) {
        logger.info('场景表已有数据，跳过初始化');
        return this.findAll();
      }
      
      logger.info('初始化默认邮件场景...');
      const defaultScenarios = EmailScenarioEntity.getDefaultScenarios();
      const insertedScenarios: EmailScenarioEntity[] = [];
      
      // 插入每个默认场景
      for (const scenario of defaultScenarios) {
        try {
          // 设置Prompt模板（从prompts库中获取）
          // 注意：这里需要根据场景类型设置正确的prompt模板
          // 暂时使用场景名称作为模板标识
          const inserted = await this.create(scenario);
          insertedScenarios.push(inserted);
          logger.debug(`场景 "${scenario.name}" 初始化成功`);
        } catch (error) {
          logger.warn(`场景 "${scenario.name}" 初始化失败:`, error.message);
        }
      }
      
      logger.info(`成功初始化 ${insertedScenarios.length} 个默认场景`);
      return insertedScenarios;
    } catch (error) {
      logger.error('初始化默认场景失败:', error);
      throw error;
    }
  }
  
  /**
   * 根据场景类型获取或创建场景
   */
  async getOrCreateByType(scenarioType: EmailScenario): Promise<EmailScenarioEntity> {
    const existing = await this.findByType(scenarioType);
    
    if (existing) {
      return existing;
    }
    
    // 从默认场景中查找
    const defaultScenarios = EmailScenarioEntity.getDefaultScenarios();
    const defaultScenario = defaultScenarios.find(s => s.scenarioType === scenarioType);
    
    if (!defaultScenario) {
      throw new Error(`未知的场景类型: ${scenarioType}`);
    }
    
    // 创建新场景
    return await this.create(defaultScenario);
  }
  
  /**
   * 更新场景的Prompt模板
   */
  async updatePromptTemplate(scenarioId: number, promptTemplate: string): Promise<boolean> {
    try {
      const result = await DatabaseManager.query(
        'UPDATE email_scenarios SET prompt_template = ? WHERE id = ?',
        [promptTemplate, scenarioId]
      );
      
      const affectedRows = (result as any).affectedRows;
      return affectedRows > 0;
    } catch (error) {
      logger.error('更新场景Prompt模板失败:', { scenarioId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 搜索场景（按名称或描述）
   */
  async search(query: string, limit: number = 10): Promise<EmailScenarioEntity[]> {
    try {
      const rows = await DatabaseManager.query(
        `SELECT * FROM email_scenarios WHERE name LIKE ? OR description LIKE ? LIMIT ?`,
        [`%${query}%`, `%${query}%`, limit]
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('搜索场景失败:', { query, limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取场景统计信息
   */
  async getStats(): Promise<{
    totalScenarios: number;
    scenarioTypeDistribution: Record<string, number>;
    mostUsedScenario?: EmailScenarioEntity;
  }> {
    try {
      // 总场景数
      const totalResult = await DatabaseManager.query(
        'SELECT COUNT(*) as total FROM email_scenarios'
      );
      const totalScenarios = totalResult[0].total;
      
      // 场景类型分布
      const distributionResult = await DatabaseManager.query(
        'SELECT scenario_type, COUNT(*) as count FROM email_scenarios GROUP BY scenario_type'
      );
      
      const scenarioTypeDistribution: Record<string, number> = {};
      distributionResult.forEach((row: any) => {
        scenarioTypeDistribution[row.scenario_type] = row.count;
      });
      
      // 最常使用的场景（需要关联email_records表）
      let mostUsedScenario: EmailScenarioEntity | undefined;
      try {
        const usageResult = await DatabaseManager.query(`
          SELECT s.*, COUNT(r.id) as usage_count
          FROM email_scenarios s
          LEFT JOIN email_records r ON s.id = r.scenario_id
          GROUP BY s.id
          ORDER BY usage_count DESC
          LIMIT 1
        `);
        
        if (usageResult.length > 0) {
          mostUsedScenario = this.rowToEntity(usageResult[0]);
        }
      } catch (error) {
        // 如果关联查询失败，忽略此统计
        logger.debug('获取最常使用场景失败（可能表不存在）:', error.message);
      }
      
      return {
        totalScenarios,
        scenarioTypeDistribution,
        mostUsedScenario
      };
    } catch (error) {
      logger.error('获取场景统计信息失败:', { error: error.message });
      throw error;
    }
  }
  
  /**
   * 批量更新场景
   */
  async batchUpdate(scenarios: Partial<EmailScenarioEntity>[]): Promise<number> {
    let updatedCount = 0;
    
    for (const scenarioData of scenarios) {
      if (!scenarioData.id) {
        logger.warn('批量更新跳过无ID的场景');
        continue;
      }
      
      try {
        const success = await this.update(scenarioData.id, scenarioData);
        if (success) updatedCount++;
      } catch (error) {
        logger.error(`批量更新场景 ${scenarioData.id} 失败:`, error.message);
      }
    }
    
    return updatedCount;
  }
  
  /**
   * 获取场景类型映射
   */
  async getScenarioTypeMap(): Promise<Record<EmailScenario, EmailScenarioEntity>> {
    const scenarios = await this.findAll();
    const map: Record<EmailScenario, EmailScenarioEntity> = {} as any;
    
    scenarios.forEach(scenario => {
      map[scenario.scenarioType] = scenario;
    });
    
    return map;
  }
}

// 导出单例实例
export const emailScenarioRepository = new EmailScenarioRepository();