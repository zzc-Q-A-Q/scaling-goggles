/**
 * 数据库种子数据脚本
 * 用于初始化默认数据，如邮件场景、测试用户等
 */

import { DatabaseManager } from '../config';
import { emailScenarioRepository } from '../repositories/EmailScenarioRepository';
import { userRepository } from '../repositories/UserRepository';
import { createLogger } from '@/utils/logger';

const logger = createLogger('seeder');

export interface SeederOptions {
  force?: boolean; // 是否强制重新初始化
  includeTestData?: boolean; // 是否包含测试数据
}

/**
 * 主种子函数
 */
export async function seed(options: SeederOptions = {}): Promise<void> {
  const { force = false, includeTestData = false } = options;
  
  logger.info('开始执行数据库种子脚本', { force, includeTestData });
  
  try {
    // 1. 初始化邮件场景
    await seedEmailScenarios(force);
    
    // 2. 初始化测试用户（如果启用）
    if (includeTestData) {
      await seedTestUsers();
      await seedTestEmailRecords();
    }
    
    logger.info('数据库种子脚本执行完成');
  } catch (error) {
    logger.error('数据库种子脚本执行失败:', error);
    throw error;
  }
}

/**
 * 初始化邮件场景
 */
async function seedEmailScenarios(force: boolean): Promise<void> {
  try {
    // 检查是否已有场景
    const existingCount = await emailScenarioRepository.count();
    
    if (existingCount > 0 && !force) {
      logger.info(`已有 ${existingCount} 个邮件场景，跳过初始化`);
      return;
    }
    
    if (force && existingCount > 0) {
      logger.info('强制重新初始化邮件场景，清空现有数据...');
      await DatabaseManager.query('DELETE FROM email_scenarios');
    }
    
    logger.info('初始化默认邮件场景...');
    const scenarios = await emailScenarioRepository.initializeDefaultScenarios();
    
    logger.info(`成功初始化 ${scenarios.length} 个默认邮件场景`);
  } catch (error) {
    logger.error('初始化邮件场景失败:', error);
    throw error;
  }
}

/**
 * 初始化测试用户
 */
async function seedTestUsers(): Promise<void> {
  try {
    logger.info('初始化测试用户...');
    
    const testUsers = [
      {
        feishuUserId: 'test_user_001',
        email: 'test.user1@company.com',
        displayName: '测试用户一',
        avatarUrl: '',
        permissions: {
          canSendEmail: true,
          canUseAI: true,
          canManageTemplates: false,
          canManageKnowledge: false,
          canViewAnalytics: false
        }
      },
      {
        feishuUserId: 'test_user_002',
        email: 'test.user2@company.com',
        displayName: '测试用户二',
        avatarUrl: '',
        permissions: {
          canSendEmail: true,
          canUseAI: true,
          canManageTemplates: true,
          canManageKnowledge: true,
          canViewAnalytics: true
        }
      },
      {
        feishuUserId: 'test_admin_001',
        email: 'admin@company.com',
        displayName: '系统管理员',
        avatarUrl: '',
        permissions: {
          canSendEmail: true,
          canUseAI: true,
          canManageTemplates: true,
          canManageKnowledge: true,
          canViewAnalytics: true
        }
      }
    ];
    
    let createdCount = 0;
    for (const userData of testUsers) {
      try {
        const existing = await userRepository.findByFeishuUserId(userData.feishuUserId);
        if (existing) {
          logger.debug(`测试用户已存在: ${userData.email}`);
          continue;
        }
        
        await userRepository.upsertByFeishuId(userData);
        createdCount++;
        logger.debug(`创建测试用户: ${userData.email}`);
      } catch (error) {
        logger.warn(`创建测试用户 ${userData.email} 失败:`, error.message);
      }
    }
    
    logger.info(`成功创建/更新 ${createdCount} 个测试用户`);
  } catch (error) {
    logger.error('初始化测试用户失败:', error);
    throw error;
  }
}

/**
 * 初始化测试邮件记录
 */
async function seedTestEmailRecords(): Promise<void> {
  try {
    logger.info('初始化测试邮件记录...');
    
    // 获取测试用户
    const testUser = await userRepository.findByFeishuUserId('test_user_001');
    if (!testUser) {
      logger.warn('测试用户不存在，跳过初始化测试邮件记录');
      return;
    }
    
    // 获取场景
    const scenarios = await emailScenarioRepository.findAll();
    if (scenarios.length === 0) {
      logger.warn('没有可用的邮件场景，跳过初始化测试邮件记录');
      return;
    }
    
    const testRecords = [
      {
        userId: testUser.id,
        scenarioId: scenarios[0].id,
        scenarioType: scenarios[0].scenarioType,
        originalContent: '王经理，我们需要在下周五前完成项目方案，请提供相关数据和报价。',
        polishedContent: '尊敬的王经理：\n\n您好！希望您一切顺利。\n\n关于项目方案，我们计划在下周五前完成最终版本。为确保方案的质量和准确性，恳请您在下周三前提供相关数据和初步报价。\n\n如有任何疑问或需要协调的事项，请随时与我联系。\n\n期待您的回复！\n\n祝好！\n\n李四\n项目经理',
        subject: '关于项目方案的数据和报价请求',
        recipients: [
          { name: '王经理', email: 'wang.manager@client.com', type: 'to' }
        ],
        status: { status: 'sent', sentAt: new Date(Date.now() - 86400000) } // 1天前
      },
      {
        userId: testUser.id,
        scenarioId: scenarios[1].id,
        scenarioType: scenarios[1].scenarioType,
        originalContent: '小明，昨天的会议纪要发我一下，还有下周的排期表。',
        polishedContent: '小明：\n\n你好！\n\n请将昨天的会议纪要发我一份，另外还需要下周的排期表。\n\n谢谢！\n\n李四',
        subject: '会议纪要和排期表',
        recipients: [
          { name: '小明', email: 'xiaoming@company.com', type: 'to' }
        ],
        status: { status: 'draft' }
      },
      {
        userId: testUser.id,
        scenarioId: scenarios[2].id,
        scenarioType: scenarios[2].scenarioType,
        originalContent: '领导，项目遇到了一些技术难题，需要额外资源支持。',
        polishedContent: '尊敬的领导：\n\n您好！\n\n关于当前项目，我们在实施过程中遇到了一些技术难题，主要涉及系统集成和数据迁移方面。经过团队评估，要确保项目按时交付，需要额外的技术资源支持。\n\n具体需求：\n1. 一名资深后端工程师（2周）\n2. 数据库优化支持（1周）\n\n恳请领导审阅并批示。\n\n谢谢！\n\n李四\n项目负责人',
        subject: '关于项目技术难题的资源请求',
        recipients: [
          { name: '张总', email: 'zhang.ceo@company.com', type: 'to' }
        ],
        status: { status: 'sent', sentAt: new Date(Date.now() - 172800000) } // 2天前
      }
    ];
    
    let createdCount = 0;
    for (const recordData of testRecords) {
      try {
        // 创建邮件记录
        const record = await DatabaseManager.query(
          `INSERT INTO email_records (
            id, user_id, scenario_id, scenario_type, original_content, 
            polished_content, subject, recipient_emails, status, sent_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            `test_record_${Date.now()}_${createdCount}`,
            recordData.userId,
            recordData.scenarioId,
            recordData.scenarioType,
            recordData.originalContent,
            recordData.polishedContent,
            recordData.subject,
            JSON.stringify(recordData.recipients),
            recordData.status.status,
            recordData.status.sentAt || null,
            new Date()
          ]
        );
        
        createdCount++;
        logger.debug(`创建测试邮件记录: ${recordData.subject}`);
      } catch (error) {
        logger.warn(`创建测试邮件记录失败:`, error.message);
      }
    }
    
    logger.info(`成功创建 ${createdCount} 个测试邮件记录`);
  } catch (error) {
    logger.error('初始化测试邮件记录失败:', error);
    throw error;
  }
}

/**
 * 清空测试数据
 */
export async function clearTestData(): Promise<void> {
  try {
    logger.info('清空测试数据...');
    
    // 删除测试邮件记录
    const deletedRecords = await DatabaseManager.query(
      "DELETE FROM email_records WHERE id LIKE 'test_record_%'"
    );
    
    // 删除测试用户（保留飞书用户ID以test_开头的）
    const deletedUsers = await DatabaseManager.query(
      "DELETE FROM users WHERE feishu_user_id LIKE 'test_%'"
    );
    
    logger.info(`清空测试数据完成: 删除 ${deletedRecords.affectedRows} 条记录, ${deletedUsers.affectedRows} 个用户`);
  } catch (error) {
    logger.error('清空测试数据失败:', error);
    throw error;
  }
}

/**
 * 获取种子状态
 */
export async function getSeedStatus(): Promise<{
  scenarios: { total: number; defaultInitialized: boolean };
  testUsers: number;
  testRecords: number;
}> {
  try {
    const scenarioCount = await emailScenarioRepository.count();
    const scenarios = await emailScenarioRepository.findAll();
    
    const testUserCount = await DatabaseManager.query(
      "SELECT COUNT(*) as count FROM users WHERE feishu_user_id LIKE 'test_%'"
    );
    
    const testRecordCount = await DatabaseManager.query(
      "SELECT COUNT(*) as count FROM email_records WHERE id LIKE 'test_record_%'"
    );
    
    return {
      scenarios: {
        total: scenarioCount,
        defaultInitialized: scenarios.length >= 6 // 至少6个默认场景
      },
      testUsers: testUserCount[0]?.count || 0,
      testRecords: testRecordCount[0]?.count || 0
    };
  } catch (error) {
    logger.error('获取种子状态失败:', error);
    throw error;
  }
}

/**
 * CLI入口点
 */
async function main(): Promise<void> {
  const command = process.argv[2] || 'seed';
  const options: SeederOptions = {
    force: process.argv.includes('--force'),
    includeTestData: process.argv.includes('--test-data')
  };
  
  try {
    // 初始化数据库连接
    await DatabaseManager.initialize();
    
    switch (command) {
      case 'seed':
        await seed(options);
        break;
      case 'clear':
        await clearTestData();
        break;
      case 'status':
        const status = await getSeedStatus();
        console.log('\n种子状态:');
        console.log('='.repeat(50));
        console.log(`邮件场景: ${status.scenarios.total} 个 (默认初始化: ${status.scenarios.defaultInitialized ? '是' : '否'})`);
        console.log(`测试用户: ${status.testUsers} 个`);
        console.log(`测试邮件记录: ${status.testRecords} 条`);
        console.log('='.repeat(50));
        break;
      default:
        console.log(`未知命令: ${command}`);
        console.log('可用命令:');
        console.log('  npm run db:seed           执行种子脚本');
        console.log('  npm run db:seed --force   强制重新初始化');
        console.log('  npm run db:seed --test-data 包含测试数据');
        console.log('  npm run db:seed:clear     清空测试数据');
        console.log('  npm run db:seed:status    查看种子状态');
        process.exit(1);
    }
    
    // 关闭数据库连接
    await DatabaseManager.shutdown();
    
    console.log('种子操作完成');
    process.exit(0);
  } catch (error) {
    console.error('种子操作失败:', error);
    await DatabaseManager.shutdown();
    process.exit(1);
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  main().catch(error => {
    console.error('种子脚本执行失败:', error);
    process.exit(1);
  });
}