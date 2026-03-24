/**
 * 邮件润色引擎使用示例
 */

import { AIService } from '@/services/AIService';
import { PolishEngine } from '@/services/PolishEngine';
import { KnowledgeBaseService } from '@/services/KnowledgeBaseService';
import { EmailScenario } from '@/types';

/**
 * 示例1：基本使用
 */
async function exampleBasicUsage() {
  console.log('=== 示例1：基本使用 ===');
  
  // 1. 初始化AI服务
  const aiService = new AIService({
    apiKey: process.env.OPENCODE_API_KEY || 'test-key',
    apiBaseUrl: process.env.OPENCODE_API_BASE_URL || 'https://api.opencode.ai/v1',
    model: process.env.OPENCODE_MODEL || 'gpt-4'
  });
  
  // 2. 初始化知识库服务
  const knowledgeBaseService = new KnowledgeBaseService({
    storageType: 'filesystem'
  });
  await knowledgeBaseService.initialize();
  
  // 3. 初始化润色引擎
  const polishEngine = new PolishEngine({
    aiService,
    knowledgeBaseService,
    enableKnowledgeBase: true
  });
  
  // 4. 准备润色请求
  const polishRequest = {
    content: {
      original: '王经理，我们需要在下周五前完成项目方案，请提供相关数据和报价。',
      scenario: EmailScenario.FORMAL_BUSINESS,
      subject: '关于Q3项目合作的方案沟通'
    },
    recipients: [
      { name: '王经理', email: 'wang@company.com', relationship: '客户' }
    ],
    userId: 'user_001',
    useKnowledgeBase: true
  };
  
  // 5. 执行润色
  try {
    console.log('开始润色邮件...');
    const result = await polishEngine.polishEmail(polishRequest);
    
    console.log('润色成功！');
    console.log(`原始内容: ${result.originalContent}`);
    console.log(`润色后内容: ${result.polishedContent}`);
    console.log(`润色耗时: ${result.polishTime}ms`);
    console.log(`改进点: ${result.analysis.improvements.join(', ')}`);
    
    return result;
  } catch (error) {
    console.error('润色失败:', error);
    throw error;
  }
}

/**
 * 示例2：二次优化
 */
async function exampleRepolish() {
  console.log('\n=== 示例2：二次优化 ===');
  
  // 初始化服务
  const aiService = new AIService({
    apiKey: 'test-key',
    apiBaseUrl: 'https://api.opencode.ai/v1',
    model: 'gpt-4'
  });
  
  const polishEngine = new PolishEngine({
    aiService
  });
  
  // 模拟一个需要精简的邮件内容
  const overlyVerboseEmail = `尊敬的王经理：

您好！

首先，请允许我代表我们公司向贵公司致以最诚挚的问候和最美好的祝愿。在这个阳光明媚的日子里，我非常荣幸能够有机会通过这封邮件与您进行沟通和交流。

关于我们之前讨论过的那个非常重要的项目合作方案事宜，经过我们团队内部的深入研究和仔细分析，我们认为这个项目具有非常重要的战略意义和巨大的商业价值。因此，我们希望能够在下一个星期五之前，也就是本月15日之前，完成整个项目方案的详细规划和具体设计。

为了实现这个目标，我们需要贵公司提供一些相关的数据资料和初步的报价信息。具体来说，我们需要贵公司提供过去三年内的相关业务数据、市场分析报告、竞争对手情况、技术参数规格等详细资料。同时，我们也希望贵公司能够根据这些资料，给出一个初步的项目报价方案。

我们相信，通过我们双方的共同努力和紧密合作，这个项目一定能够取得圆满的成功，为我们双方带来巨大的商业利益和品牌价值。

期待您的回复！

此致
敬礼！

张三
项目经理
ABC公司
2024年3月24日`;
  
  console.log('原始邮件（过于冗长）:');
  console.log(overlyVerboseEmail.substring(0, 200) + '...');
  
  try {
    console.log('\n开始二次优化（精简压缩）...');
    const result = await polishEngine.repolishEmail(
      overlyVerboseEmail,
      'emergency_concise'
    );
    
    console.log('二次优化成功！');
    console.log(`精简后内容: ${result.polishedContent.substring(0, 200)}...`);
    console.log(`长度变化: ${result.changes.lengthChanged} 字符`);
    
    return result;
  } catch (error) {
    console.error('二次优化失败:', error);
    throw error;
  }
}

/**
 * 示例3：不同场景测试
 */
async function exampleDifferentScenarios() {
  console.log('\n=== 示例3：不同场景测试 ===');
  
  const aiService = new AIService({
    apiKey: 'test-key',
    apiBaseUrl: 'https://api.opencode.ai/v1',
    model: 'gpt-4'
  });
  
  const polishEngine = new PolishEngine({
    aiService
  });
  
  const scenarios = [
    {
      name: '内部工作对接',
      scenario: EmailScenario.INTERNAL_COLLABORATION,
      content: '小李，周报的数据还没给我，明天就要交了，赶紧发一下。',
      recipient: { name: '小李', email: 'li@company.com', relationship: '同事' }
    },
    {
      name: '向上汇报',
      scenario: EmailScenario.UPWARD_REPORTING,
      content: '领导，项目遇到技术难题，需要额外两周时间，预算也要增加10%。',
      recipient: { name: '张总', email: 'zhang@company.com', relationship: '领导' }
    },
    {
      name: '对外邀请',
      scenario: EmailScenario.EXTERNAL_INVITATION,
      content: '王老师，我们有个技术分享会，想邀请您来做嘉宾，讲AI应用。',
      recipient: { name: '王教授', email: 'wang@university.edu', relationship: '专家' }
    }
  ];
  
  for (const testCase of scenarios) {
    console.log(`\n--- ${testCase.name} ---`);
    
    const polishRequest = {
      content: {
        original: testCase.content,
        scenario: testCase.scenario
      },
      recipients: [testCase.recipient],
      userId: 'user_001'
    };
    
    try {
      const result = await polishEngine.polishEmail(polishRequest);
      console.log(`场景: ${testCase.name}`);
      console.log(`润色结果: ${result.polishedContent.substring(0, 100)}...`);
      console.log(`语气改进: ${result.changes.toneImproved ? '是' : '否'}`);
    } catch (error) {
      console.error(`${testCase.name} 润色失败:`, error.message);
    }
  }
}

/**
 * 示例4：服务状态检查
 */
async function exampleServiceStatus() {
  console.log('\n=== 示例4：服务状态检查 ===');
  
  const aiService = new AIService({
    apiKey: 'test-key',
    apiBaseUrl: 'https://api.opencode.ai/v1',
    model: 'gpt-4'
  });
  
  const knowledgeBaseService = new KnowledgeBaseService({
    storageType: 'filesystem'
  });
  await knowledgeBaseService.initialize();
  
  const polishEngine = new PolishEngine({
    aiService,
    knowledgeBaseService
  });
  
  // 检查AI服务状态
  const aiStatus = aiService.getStatus();
  console.log('AI服务状态:');
  console.log(`  - 已初始化: ${aiStatus.initialized ? '是' : '否'}`);
  console.log(`  - 模型: ${aiStatus.model}`);
  console.log(`  - 可用: ${aiStatus.available ? '是' : '否'}`);
  
  // 检查知识库状态
  const kbStatus = knowledgeBaseService.getStatus();
  console.log('\n知识库状态:');
  console.log(`  - 已初始化: ${kbStatus.initialized ? '是' : '否'}`);
  console.log(`  - 文档数量: ${kbStatus.totalDocuments}`);
  console.log(`  - 向量搜索: ${kbStatus.vectorSearchEnabled ? '启用' : '禁用'}`);
  
  // 检查润色引擎状态
  const engineStatus = polishEngine.getStatus();
  console.log('\n润色引擎状态:');
  console.log(`  - AI服务可用: ${engineStatus.aiServiceAvailable ? '是' : '否'}`);
  console.log(`  - 知识库可用: ${engineStatus.knowledgeBaseAvailable ? '是' : '否'}`);
  console.log(`  - 缓存大小: ${engineStatus.cacheSize}`);
  console.log(`  - 知识库启用: ${engineStatus.config.enableKnowledgeBase ? '是' : '否'}`);
}

/**
 * 主函数
 */
async function main() {
  console.log('邮件润色引擎示例程序\n');
  
  try {
    // 运行示例
    await exampleBasicUsage();
    await exampleRepolish();
    await exampleDifferentScenarios();
    await exampleServiceStatus();
    
    console.log('\n所有示例运行完成！');
  } catch (error) {
    console.error('示例运行失败:', error);
    process.exit(1);
  }
}

// 执行主函数
if (require.main === module) {
  main().catch(console.error);
}

export {
  exampleBasicUsage,
  exampleRepolish,
  exampleDifferentScenarios,
  exampleServiceStatus
};