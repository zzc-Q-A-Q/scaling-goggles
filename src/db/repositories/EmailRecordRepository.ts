/**
 * 邮件记录数据访问层
 */

import { BaseRepository } from './BaseRepository';
import { EmailRecord, EmailRecordStatus } from '../entities/EmailRecord';
import { EmailScenario } from '@/types';
import { DatabaseManager } from '../config';
import { createLogger } from '@/utils/logger';

const logger = createLogger('EmailRecordRepository');

export class EmailRecordRepository extends BaseRepository<EmailRecord> {
  protected tableName = 'email_records';
  protected primaryKey = 'id';
  
  protected rowToEntity(row: any): EmailRecord {
    const record = new EmailRecord();
    return record.fromRow(row);
  }
  
  protected entityToRow(entity: EmailRecord): Record<string, any> {
    return entity.toRow();
  }
  
  /**
   * 根据用户ID查找邮件记录
   */
  async findByUserId(userId: string, limit: number = 50): Promise<EmailRecord[]> {
    try {
      const rows = await DatabaseManager.query(
        'SELECT * FROM email_records WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
        [userId, limit]
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('根据用户ID查找邮件记录失败:', { userId, limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 根据场景ID查找邮件记录
   */
  async findByScenarioId(scenarioId: number, limit: number = 50): Promise<EmailRecord[]> {
    try {
      const rows = await DatabaseManager.query(
        'SELECT * FROM email_records WHERE scenario_id = ? ORDER BY created_at DESC LIMIT ?',
        [scenarioId, limit]
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('根据场景ID查找邮件记录失败:', { scenarioId, limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 根据状态查找邮件记录
   */
  async findByStatus(status: EmailRecordStatus['status'], limit: number = 100): Promise<EmailRecord[]> {
    try {
      const rows = await DatabaseManager.query(
        'SELECT * FROM email_records WHERE status = ? ORDER BY created_at DESC LIMIT ?',
        [status, limit]
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('根据状态查找邮件记录失败:', { status, limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 查找待发送的邮件记录
   */
  async findPending(limit: number = 50): Promise<EmailRecord[]> {
    try {
      const rows = await DatabaseManager.query(
        'SELECT * FROM email_records WHERE status = "pending" ORDER BY created_at ASC LIMIT ?',
        [limit]
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('查找待发送邮件记录失败:', { limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 查找发送失败的邮件记录（可重试）
   */
  async findFailedRetryable(limit: number = 50): Promise<EmailRecord[]> {
    try {
      const rows = await DatabaseManager.query(
        `SELECT * FROM email_records 
         WHERE status = 'failed' 
         AND (retry_count IS NULL OR retry_count < 3)
         ORDER BY created_at ASC 
         LIMIT ?`,
        [limit]
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('查找可重试的失败邮件记录失败:', { limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 更新邮件记录状态
   */
  async updateStatus(
    recordId: string, 
    status: EmailRecordStatus['status'],
    errorMessage?: string,
    messageId?: string
  ): Promise<boolean> {
    try {
      const updates: Record<string, any> = {
        status,
        updated_at: new Date()
      };
      
      if (status === 'sent') {
        updates.sent_at = new Date();
        if (messageId) {
          updates.metadata = JSON.stringify({ messageId });
        }
      } else if (status === 'failed' && errorMessage) {
        updates.error_message = errorMessage;
        updates.retry_count = DatabaseManager.query(
          'SELECT COALESCE(retry_count, 0) + 1 as new_retry_count FROM email_records WHERE id = ?',
          [recordId]
        ).then((result: any) => result[0]?.new_retry_count || 1);
      }
      
      const setClause = Object.keys(updates)
        .map(key => `${key} = ?`)
        .join(', ');
      const values = [...Object.values(updates), recordId];
      
      const result = await DatabaseManager.query(
        `UPDATE email_records SET ${setClause} WHERE id = ?`,
        values
      );
      
      const affectedRows = (result as any).affectedRows;
      return affectedRows > 0;
    } catch (error) {
      logger.error('更新邮件记录状态失败:', { recordId, status, error: error.message });
      throw error;
    }
  }
  
  /**
   * 标记为发送中
   */
  async markAsPending(recordId: string): Promise<boolean> {
    try {
      const result = await DatabaseManager.query(
        `UPDATE email_records 
         SET status = 'pending', 
             retry_count = COALESCE(retry_count, 0) + 1,
             updated_at = NOW()
         WHERE id = ?`,
        [recordId]
      );
      
      const affectedRows = (result as any).affectedRows;
      return affectedRows > 0;
    } catch (error) {
      logger.error('标记邮件记录为发送中失败:', { recordId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 标记为已发送
   */
  async markAsSent(recordId: string, messageId?: string): Promise<boolean> {
    try {
      const updates: any = {
        status: 'sent',
        sent_at: new Date(),
        updated_at: new Date()
      };
      
      if (messageId) {
        updates.metadata = JSON.stringify({ messageId });
      }
      
      const setClause = Object.keys(updates)
        .map(key => `${key} = ?`)
        .join(', ');
      const values = [...Object.values(updates), recordId];
      
      const result = await DatabaseManager.query(
        `UPDATE email_records SET ${setClause} WHERE id = ?`,
        values
      );
      
      const affectedRows = (result as any).affectedRows;
      return affectedRows > 0;
    } catch (error) {
      logger.error('标记邮件记录为已发送失败:', { recordId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 标记为发送失败
   */
  async markAsFailed(recordId: string, errorMessage: string): Promise<boolean> {
    try {
      const result = await DatabaseManager.query(
        `UPDATE email_records 
         SET status = 'failed', 
             error_message = ?,
             retry_count = COALESCE(retry_count, 0) + 1,
             updated_at = NOW()
         WHERE id = ?`,
        [errorMessage, recordId]
      );
      
      const affectedRows = (result as any).affectedRows;
      return affectedRows > 0;
    } catch (error) {
      logger.error('标记邮件记录为发送失败失败:', { recordId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 根据用户和时间范围查找邮件记录
   */
  async findByUserAndDateRange(
    userId: string, 
    startDate: Date, 
    endDate: Date
  ): Promise<EmailRecord[]> {
    try {
      const rows = await DatabaseManager.query(
        'SELECT * FROM email_records WHERE user_id = ? AND created_at BETWEEN ? AND ? ORDER BY created_at DESC',
        [userId, startDate, endDate]
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('根据用户和时间范围查找邮件记录失败:', { 
        userId, startDate, endDate, error: error.message 
      });
      throw error;
    }
  }
  
  /**
   * 获取用户邮件统计
   */
  async getUserStats(userId: string): Promise<{
    totalEmails: number;
    sentEmails: number;
    failedEmails: number;
    draftEmails: number;
    avgImprovementRatio: number;
    mostUsedScenario?: EmailScenario;
  }> {
    try {
      // 基本统计
      const statsResult = await DatabaseManager.query(`
        SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
          SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft
        FROM email_records 
        WHERE user_id = ?
      `, [userId]);
      
      const stats = statsResult[0];
      
      // 平均改进比例（需要计算）
      let avgImprovementRatio = 0;
      try {
        // 注意：improvement_ratio不是数据库字段，需要从内容长度计算
        // 这里简化处理，返回0
        avgImprovementRatio = 0;
      } catch (error) {
        logger.debug('计算平均改进比例失败:', error.message);
      }
      
      // 最常使用的场景
      let mostUsedScenario: EmailScenario | undefined;
      try {
        const scenarioResult = await DatabaseManager.query(`
          SELECT scenario_type, COUNT(*) as count
          FROM email_records
          WHERE user_id = ?
          GROUP BY scenario_type
          ORDER BY count DESC
          LIMIT 1
        `, [userId]);
        
        if (scenarioResult.length > 0) {
          mostUsedScenario = scenarioResult[0].scenario_type as EmailScenario;
        }
      } catch (error) {
        logger.debug('获取最常使用场景失败:', error.message);
      }
      
      return {
        totalEmails: stats.total || 0,
        sentEmails: stats.sent || 0,
        failedEmails: stats.failed || 0,
        draftEmails: stats.draft || 0,
        avgImprovementRatio,
        mostUsedScenario
      };
    } catch (error) {
      logger.error('获取用户邮件统计失败:', { userId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取系统邮件统计
   */
  async getSystemStats(): Promise<{
    totalEmails: number;
    sentEmails: number;
    failedEmails: number;
    pendingEmails: number;
    avgResponseTime: number;
    dailyVolume: Array<{ date: string; count: number }>;
  }> {
    try {
      // 基本统计
      const statsResult = await DatabaseManager.query(`
        SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending
        FROM email_records
      `);
      
      const stats = statsResult[0];
      
      // 平均响应时间（从创建到发送的时间）
      let avgResponseTime = 0;
      try {
        const timeResult = await DatabaseManager.query(`
          SELECT AVG(TIMESTAMPDIFF(SECOND, created_at, sent_at)) as avg_seconds
          FROM email_records
          WHERE status = 'sent' AND sent_at IS NOT NULL
        `);
        
        avgResponseTime = timeResult[0]?.avg_seconds || 0;
      } catch (error) {
        logger.debug('计算平均响应时间失败:', error.message);
      }
      
      // 每日邮件量（最近7天）
      let dailyVolume: Array<{ date: string; count: number }> = [];
      try {
        const volumeResult = await DatabaseManager.query(`
          SELECT 
            DATE(created_at) as date,
            COUNT(*) as count
          FROM email_records
          WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
          GROUP BY DATE(created_at)
          ORDER BY date DESC
        `);
        
        dailyVolume = volumeResult.map((row: any) => ({
          date: row.date.toISOString().split('T')[0],
          count: row.count
        }));
      } catch (error) {
        logger.debug('获取每日邮件量失败:', error.message);
      }
      
      return {
        totalEmails: stats.total || 0,
        sentEmails: stats.sent || 0,
        failedEmails: stats.failed || 0,
        pendingEmails: stats.pending || 0,
        avgResponseTime,
        dailyVolume
      };
    } catch (error) {
      logger.error('获取系统邮件统计失败:', { error: error.message });
      throw error;
    }
  }
  
  /**
   * 搜索邮件记录（按内容、主题或收件人）
   */
  async search(
    query: string, 
    userId?: string,
    limit: number = 20
  ): Promise<EmailRecord[]> {
    try {
      let sql = `
        SELECT * FROM email_records 
        WHERE (original_content LIKE ? OR polished_content LIKE ? OR subject LIKE ?)
      `;
      const params: any[] = [`%${query}%`, `%${query}%`, `%${query}%`];
      
      if (userId) {
        sql += ' AND user_id = ?';
        params.push(userId);
      }
      
      sql += ' ORDER BY created_at DESC LIMIT ?';
      params.push(limit);
      
      const rows = await DatabaseManager.query(sql, params);
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('搜索邮件记录失败:', { query, userId, limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 批量删除旧记录（归档）
   */
  async archiveOldRecords(days: number = 90): Promise<number> {
    try {
      const result = await DatabaseManager.query(
        'DELETE FROM email_records WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY) AND status = "sent"',
        [days]
      );
      
      const affectedRows = (result as any).affectedRows;
      logger.info(`归档了 ${affectedRows} 条 ${days} 天前的已发送邮件记录`);
      return affectedRows;
    } catch (error) {
      logger.error('归档旧邮件记录失败:', { days, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取热门场景排名
   */
  async getTopScenarios(limit: number = 5): Promise<Array<{
    scenarioId: number;
    scenarioType: EmailScenario;
    count: number;
  }>> {
    try {
      const result = await DatabaseManager.query(`
        SELECT 
          scenario_id,
          scenario_type,
          COUNT(*) as count
        FROM email_records
        GROUP BY scenario_id, scenario_type
        ORDER BY count DESC
        LIMIT ?
      `, [limit]);
      
      return result.map((row: any) => ({
        scenarioId: row.scenario_id,
        scenarioType: row.scenario_type,
        count: row.count
      }));
    } catch (error) {
      logger.error('获取热门场景排名失败:', { limit, error: error.message });
      throw error;
    }
  }
}

// 导出单例实例
export const emailRecordRepository = new EmailRecordRepository();