/**
 * 数据库初始化迁移脚本
 * 创建所有必要的表结构
 */

import { DatabaseManager } from '../config';
import { createLogger } from '@/utils/logger';

const logger = createLogger('migration');

export async function up(): Promise<void> {
  logger.info('开始执行数据库迁移：创建表结构...');
  
  try {
    // 创建users表
    logger.info('创建users表...');
    await DatabaseManager.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(36) PRIMARY KEY,
        feishu_user_id VARCHAR(64) UNIQUE NOT NULL,
        email VARCHAR(255) NOT NULL,
        display_name VARCHAR(100),
        avatar_url TEXT,
        permissions JSON,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    logger.info('users表创建成功');
    
    // 创建email_scenarios表
    logger.info('创建email_scenarios表...');
    await DatabaseManager.query(`
      CREATE TABLE IF NOT EXISTS email_scenarios (
        id INT PRIMARY KEY AUTO_INCREMENT,
        scenario_type VARCHAR(50) NOT NULL,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        prompt_template TEXT NOT NULL,
        tone_requirement TEXT,
        format_requirement TEXT,
        key_points TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    logger.info('email_scenarios表创建成功');
    
    // 创建email_records表
    logger.info('创建email_records表...');
    await DatabaseManager.query(`
      CREATE TABLE IF NOT EXISTS email_records (
        id VARCHAR(36) PRIMARY KEY,
        user_id VARCHAR(36) NOT NULL,
        scenario_id INT NOT NULL,
        scenario_type VARCHAR(50) NOT NULL,
        original_content TEXT NOT NULL,
        polished_content TEXT NOT NULL,
        subject VARCHAR(500),
        recipient_emails JSON NOT NULL,
        status ENUM('draft', 'sent', 'failed', 'pending') DEFAULT 'draft',
        error_message TEXT,
        sent_at TIMESTAMP NULL,
        retry_count INT DEFAULT 0,
        metadata JSON,
        analysis JSON,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (scenario_id) REFERENCES email_scenarios(id) ON DELETE RESTRICT
      )
    `);
    logger.info('email_records表创建成功');
    
    // 创建索引以提高查询性能
    logger.info('创建索引...');
    
    // users表索引
    await DatabaseManager.query('CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)');
    await DatabaseManager.query('CREATE INDEX IF NOT EXISTS idx_users_feishu_id ON users(feishu_user_id)');
    
    // email_scenarios表索引
    await DatabaseManager.query('CREATE INDEX IF NOT EXISTS idx_scenarios_type ON email_scenarios(scenario_type)');
    
    // email_records表索引
    await DatabaseManager.query('CREATE INDEX IF NOT EXISTS idx_records_user_id ON email_records(user_id)');
    await DatabaseManager.query('CREATE INDEX IF NOT EXISTS idx_records_scenario_id ON email_records(scenario_id)');
    await DatabaseManager.query('CREATE INDEX IF NOT EXISTS idx_records_status ON email_records(status)');
    await DatabaseManager.query('CREATE INDEX IF NOT EXISTS idx_records_created_at ON email_records(created_at)');
    
    logger.info('所有索引创建成功');
    
    logger.info('数据库迁移完成！');
  } catch (error) {
    logger.error('数据库迁移失败:', error);
    throw error;
  }
}

export async function down(): Promise<void> {
  logger.info('开始回滚数据库迁移：删除表结构...');
  
  try {
    // 注意：删除表的顺序很重要，因为有外键约束
    logger.info('删除email_records表...');
    await DatabaseManager.query('DROP TABLE IF EXISTS email_records');
    
    logger.info('删除email_scenarios表...');
    await DatabaseManager.query('DROP TABLE IF EXISTS email_scenarios');
    
    logger.info('删除users表...');
    await DatabaseManager.query('DROP TABLE IF EXISTS users');
    
    logger.info('数据库回滚完成！');
  } catch (error) {
    logger.error('数据库回滚失败:', error);
    throw error;
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  (async () => {
    try {
      await up();
      console.log('迁移执行成功');
      process.exit(0);
    } catch (error) {
      console.error('迁移执行失败:', error);
      process.exit(1);
    }
  })();
}