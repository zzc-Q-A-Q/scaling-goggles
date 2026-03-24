/**
 * 数据库迁移运行器
 * 用于执行和回滚数据库迁移
 */

import { DatabaseManager } from './config';
import { createLogger } from '@/utils/logger';
import fs from 'fs';
import path from 'path';

const logger = createLogger('migrate');

interface MigrationFile {
  name: string;
  path: string;
  timestamp: number;
}

interface MigrationRecord {
  name: string;
  executed_at: Date;
}

/**
 * 获取所有迁移文件
 */
async function getMigrationFiles(): Promise<MigrationFile[]> {
  const migrationsDir = path.join(__dirname, 'migrations');
  
  if (!fs.existsSync(migrationsDir)) {
    logger.warn('迁移目录不存在:', migrationsDir);
    return [];
  }
  
  const files = fs.readdirSync(migrationsDir)
    .filter(file => file.endsWith('.ts') || file.endsWith('.js'))
    .map(file => {
      const match = file.match(/^(\d+)_/);
      const timestamp = match ? parseInt(match[1]) : 0;
      
      return {
        name: file,
        path: path.join(migrationsDir, file),
        timestamp
      };
    })
    .sort((a, b) => a.timestamp - b.timestamp);
  
  return files;
}

/**
 * 检查迁移表是否存在，如果不存在则创建
 */
async function ensureMigrationTable(): Promise<void> {
  const tableExists = await DatabaseManager.query(`
    SELECT COUNT(*) as count FROM information_schema.tables 
    WHERE table_schema = DATABASE() AND table_name = 'migrations'
  `);
  
  if (tableExists[0].count === 0) {
    logger.info('创建迁移记录表...');
    await DatabaseManager.query(`
      CREATE TABLE migrations (
        id INT PRIMARY KEY AUTO_INCREMENT,
        name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    logger.info('迁移记录表创建成功');
  }
}

/**
 * 获取已执行的迁移记录
 */
async function getExecutedMigrations(): Promise<MigrationRecord[]> {
  await ensureMigrationTable();
  
  try {
    const rows = await DatabaseManager.query(`
      SELECT name, executed_at FROM migrations ORDER BY executed_at
    `);
    
    return rows.map((row: any) => ({
      name: row.name,
      executed_at: new Date(row.executed_at)
    }));
  } catch (error) {
    logger.error('获取迁移记录失败:', error);
    return [];
  }
}

/**
 * 标记迁移为已执行
 */
async function markMigrationExecuted(migrationName: string): Promise<void> {
  try {
    await DatabaseManager.query(
      'INSERT INTO migrations (name) VALUES (?)',
      [migrationName]
    );
    logger.debug(`迁移 ${migrationName} 已标记为已执行`);
  } catch (error) {
    logger.error(`标记迁移 ${migrationName} 失败:`, error);
    throw error;
  }
}

/**
 * 移除迁移记录
 */
async function removeMigrationRecord(migrationName: string): Promise<void> {
  try {
    await DatabaseManager.query(
      'DELETE FROM migrations WHERE name = ?',
      [migrationName]
    );
    logger.debug(`迁移 ${migrationName} 记录已移除`);
  } catch (error) {
    logger.error(`移除迁移 ${migrationName} 记录失败:`, error);
    throw error;
  }
}

/**
 * 执行所有待处理的迁移
 */
export async function migrate(): Promise<void> {
  logger.info('开始执行数据库迁移...');
  
  try {
    // 获取所有迁移文件
    const migrationFiles = await getMigrationFiles();
    
    if (migrationFiles.length === 0) {
      logger.info('没有找到迁移文件');
      return;
    }
    
    // 获取已执行的迁移
    const executedMigrations = await getExecutedMigrations();
    const executedNames = new Set(executedMigrations.map(m => m.name));
    
    // 筛选出待执行的迁移
    const pendingMigrations = migrationFiles.filter(
      file => !executedNames.has(file.name)
    );
    
    if (pendingMigrations.length === 0) {
      logger.info('没有待执行的迁移');
      return;
    }
    
    logger.info(`找到 ${pendingMigrations.length} 个待执行的迁移`);
    
    // 按顺序执行每个迁移
    for (const migration of pendingMigrations) {
      logger.info(`执行迁移: ${migration.name}`);
      
      try {
        // 动态导入迁移模块
        const migrationModule = await import(migration.path);
        
        if (typeof migrationModule.up !== 'function') {
          throw new Error(`迁移文件 ${migration.name} 没有导出 up 函数`);
        }
        
        // 执行迁移
        await migrationModule.up();
        
        // 标记为已执行
        await markMigrationExecuted(migration.name);
        
        logger.info(`迁移 ${migration.name} 执行成功`);
      } catch (error) {
        logger.error(`迁移 ${migration.name} 执行失败:`, error);
        throw error;
      }
    }
    
    logger.info('所有迁移执行完成');
  } catch (error) {
    logger.error('迁移过程失败:', error);
    throw error;
  }
}

/**
 * 回滚最后一个迁移
 */
export async function rollback(): Promise<void> {
  logger.info('开始回滚数据库迁移...');
  
  try {
    // 获取已执行的迁移
    const executedMigrations = await getExecutedMigrations();
    
    if (executedMigrations.length === 0) {
      logger.info('没有可回滚的迁移');
      return;
    }
    
    // 获取最后一个迁移
    const lastMigration = executedMigrations[executedMigrations.length - 1];
    logger.info(`回滚迁移: ${lastMigration.name}`);
    
    // 查找对应的迁移文件
    const migrationFiles = await getMigrationFiles();
    const migrationFile = migrationFiles.find(f => f.name === lastMigration.name);
    
    if (!migrationFile) {
      throw new Error(`找不到迁移文件: ${lastMigration.name}`);
    }
    
    // 动态导入迁移模块
    const migrationModule = await import(migrationFile.path);
    
    if (typeof migrationModule.down !== 'function') {
      throw new Error(`迁移文件 ${lastMigration.name} 没有导出 down 函数`);
    }
    
    // 执行回滚
    await migrationModule.down();
    
    // 移除迁移记录
    await removeMigrationRecord(lastMigration.name);
    
    logger.info(`迁移 ${lastMigration.name} 回滚成功`);
  } catch (error) {
    logger.error('回滚过程失败:', error);
    throw error;
  }
}

/**
 * 显示迁移状态
 */
export async function status(): Promise<void> {
  logger.info('检查迁移状态...');
  
  try {
    const migrationFiles = await getMigrationFiles();
    const executedMigrations = await getExecutedMigrations();
    const executedNames = new Set(executedMigrations.map(m => m.name));
    
    console.log('\n迁移状态:');
    console.log('='.repeat(80));
    console.log(`${'状态'.padEnd(10)} ${'时间戳'.padEnd(15)} ${'迁移文件'.padEnd(40)} ${'执行时间'.padEnd(20)}`);
    console.log('='.repeat(80));
    
    for (const file of migrationFiles) {
      const executed = executedNames.has(file.name);
      const executedMigration = executedMigrations.find(m => m.name === file.name);
      
      const status = executed ? '已执行' : '待执行';
      const executedAt = executedMigration 
        ? new Date(executedMigration.executed_at).toLocaleString('zh-CN') 
        : '-';
      
      console.log(
        `${status.padEnd(10)} ${file.timestamp.toString().padEnd(15)} ${file.name.padEnd(40)} ${executedAt.padEnd(20)}`
      );
    }
    
    console.log('='.repeat(80));
    console.log(`总计: ${migrationFiles.length} 个迁移文件, ${executedMigrations.length} 个已执行`);
  } catch (error) {
    logger.error('检查迁移状态失败:', error);
    throw error;
  }
}

/**
 * CLI入口点
 */
async function main(): Promise<void> {
  const command = process.argv[2] || 'status';
  
  try {
    // 初始化数据库连接
    await DatabaseManager.initialize();
    
    switch (command) {
      case 'up':
      case 'migrate':
        await migrate();
        break;
      case 'down':
      case 'rollback':
        await rollback();
        break;
      case 'status':
        await status();
        break;
      case 'reset':
        // 重置所有迁移（危险操作）
        await rollback();
        await migrate();
        break;
      default:
        console.log(`未知命令: ${command}`);
        console.log('可用命令:');
        console.log('  npm run db:migrate   执行所有待处理的迁移');
        console.log('  npm run db:rollback  回滚最后一个迁移');
        console.log('  npm run db:status    显示迁移状态');
        console.log('  npm run db:reset     重置所有迁移（回滚后重新执行）');
        process.exit(1);
    }
    
    // 关闭数据库连接
    await DatabaseManager.shutdown();
    
    logger.info('迁移操作完成');
    process.exit(0);
  } catch (error) {
    logger.error('迁移操作失败:', error);
    await DatabaseManager.shutdown();
    process.exit(1);
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  main().catch(error => {
    console.error('迁移脚本执行失败:', error);
    process.exit(1);
  });
}