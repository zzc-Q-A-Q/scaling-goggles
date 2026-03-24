/**
 * 集成测试 - 测试完整的邮件润色流程
 */

import { PolishEngine } from '@/services/PolishEngine';
import { AIService } from '@/services/AIService';
import { KnowledgeBaseService } from '@/services/KnowledgeBaseService';
import { EmailScenario } from '@/types';
import {
  generateTestEmail,
  createMockRecipients,
  measureExecutionTime,
  calculateTimeSavings,
  estimateManualWritingTime,
  evaluatePolishQuality
} from './test-utils';

// Mock console to reduce noise
const originalConsoleLog = console.log;
const originalConsoleError = console.error;

beforeAll(() => {
  console.log = jest.fn();
  console.error = jest.fn();
});

afterAll(() => {
  console.log = originalConsoleLog;
  console.error = originalConsoleError;
});

describe('完整邮件润色流程集成测试', () => {
  let aiService: AIService;
  let knowledgeBaseService: KnowledgeBaseService;
  let polishEngine: PolishEngine;

  beforeAll(async () => {
    // 创建真实的AI服务实例（使用模拟配置）
    aiService = new AIService({
      apiKey: 'test-key',
      apiBaseUrl: 'https://api.opencode.ai/v1',
      model: 'gpt-4'
    });

    // 创建真实的知识库服务实例
    knowledgeBaseService = new KnowledgeBaseService({
      storageType: 'filesystem'
    });
    await knowledgeBaseService.initialize();

    // 创建润色引擎实例
    polishEngine = new PolishEngine({
      aiService,
      knowledgeBaseService,
      enableKnowledgeBase: true,
      cacheEnabled: false // 集成测试中禁用缓存
    });
  });

  describe('基本润色流程', () => {
    const testScenarios = [
      EmailScenario.FORMAL_BUSINESS,
      EmailScenario.INTERNAL_COLLABORATION,
      EmailScenario.UPWARD_REPORTING
    ];

    test.each(testScenarios)('应成功润色%s邮件', async (scenario) => {
      const originalContent = generateTestEmail(scenario, 'medium');
      const recipients = createMockRecipients(1);
      
      const request = {
        content: {
          original: originalContent,
          scenario
        },
        recipients,
        userId: 'integration_test_user'
      };

      // 执行润色
      const result = await polishEngine.polishEmail(request);

      // 验证结果
      expect(result.success).toBe(true);
      expect(result.originalContent).toBe(originalContent);
      expect(result.polishedContent).toBeDefined();
      expect(result.polishedContent.length).toBeGreaterThan(0);
      expect(result.polishTime).toBeGreaterThan(0);
      expect(result.metadata.scenario).toBe(scenario);
      
      // 验证润色效果
      expect(result.changes.toneImproved).toBe(true);
      expect(result.analysis.improvements.length).toBeGreaterThan(0);
      
      // 验证质量评估
      const quality = evaluatePolishQuality(originalContent, result.polishedContent);
      expect(quality.score).toBeGreaterThan(0.3); // 至少有一定的改进
    });

    it('应处理包含多个收件人的邮件', async () => {
      const originalContent = generateTestEmail(EmailScenario.FORMAL_BUSINESS, 'medium');
      const recipients = createMockRecipients(3);
      
      const request = {
        content: {
          original: originalContent,
          scenario: EmailScenario.FORMAL_BUSINESS
        },
        recipients,
        userId: 'multi_recipient_test'
      };

      const result = await polishEngine.polishEmail(request);

      expect(result.success).toBe(true);
      expect(result.analysis.improvements).toBeDefined();
    });

    it('应使用知识库上下文', async () => {
      const originalContent = '关于项目报价的邮件';
      
      const request = {
        content: {
          original: originalContent,
          scenario: EmailScenario.FORMAL_BUSINESS
        },
        recipients: createMockRecipients(1),
        userId: 'knowledge_base_test',
        useKnowledgeBase: true
      };

      const result = await polishEngine.polishEmail(request);

      expect(result.success).toBe(true);
      // 由于知识库集成，润色结果应体现规范要求
      const hasStandardElement = result.polishedContent.includes('尊敬') || 
                                 result.polishedContent.includes('您好');
      expect(hasStandardElement).toBe(true);
    });
  });

  describe('二次优化流程', () => {
    it('应使用应急Prompt进行精简', async () => {
      const lengthyContent = '这是一个非常冗长的邮件内容，包含了大量不必要的描述和重复的信息。' +
        '我们希望将其精简，只保留核心要点。' +
        '重复的信息需要被去除，冗余的表达需要简化。' +
        '最终得到一个简洁明了的版本。';
      
      const result = await polishEngine.repolishEmail(
        lengthyContent,
        'emergency_concise'
      );

      expect(result.success).toBe(true);
      expect(result.originalContent).toBe(lengthyContent);
      expect(result.polishedContent.length).toBeLessThan(lengthyContent.length * 0.9); // 应有一定精简
      expect(result.metadata.promptUsed).toBe('emergency_concise');
    });

    it('应使用应急Prompt调整语气', async () => {
      const firmContent = '请立即完成这个任务，不能有任何延迟。';
      
      const result = await polishEngine.repolishEmail(
        firmContent,
        'emergency_tone_adjust',
        '使语气更柔和'
      );

      expect(result.success).toBe(true);
      expect(result.changes.toneImproved).toBe(true);
    });

    it('应使用应急Prompt重组结构', async () => {
      const unstructuredContent = '我们需要讨论项目进展。有几个问题：预算超支，时间延误，团队协作问题。' +
        '需要解决方案。下周开会讨论。';
      
      const result = await polishEngine.repolishEmail(
        unstructuredContent,
        'emergency_highlight'
      );

      expect(result.success).toBe(true);
      // 重组后的内容应有更好的结构
      expect(result.polishedContent).toMatch(/[•\-\*]|要点|重点/); // 包含列表符号或关键词
    });
  });

  describe('性能验证', () => {
    it('润色耗时应在合理范围内', async () => {
      const originalContent = generateTestEmail(EmailScenario.FORMAL_BUSINESS, 'medium');
      
      const request = {
        content: {
          original: originalContent,
          scenario: EmailScenario.FORMAL_BUSINESS
        },
        recipients: createMockRecipients(1),
        userId: 'performance_test'
      };

      const { result, time: aiTime } = await measureExecutionTime(
        () => polishEngine.polishEmail(request),
        'AI润色'
      );

      expect(aiTime).toBeLessThan(10000); // AI润色应小于10秒（模拟情况下应更快）
      expect(result.success).toBe(true);
      
      // 计算人工撰写估计时间
      const manualTime = estimateManualWritingTime(originalContent);
      
      // 计算节省时间比例
      const savings = calculateTimeSavings(manualTime, aiTime);
      
      console.log(`性能测试结果：`);
      console.log(`- AI润色耗时: ${aiTime}ms`);
      console.log(`- 人工撰写估计耗时: ${manualTime}ms`);
      console.log(`- 耗时节省: ${savings.percentage.toFixed(1)}%`);
      
      // 验证达到验收标准（≥60%节省）
      expect(savings.percentage).toBeGreaterThan(60);
    });

    it('应对不同复杂度邮件保持稳定性能', async () => {
      const complexities = ['simple', 'medium', 'complex'] as const;
      const results = [];
      
      for (const complexity of complexities) {
        const originalContent = generateTestEmail(EmailScenario.FORMAL_BUSINESS, complexity);
        
        const request = {
          content: {
            original: originalContent,
            scenario: EmailScenario.FORMAL_BUSINESS
          },
          recipients: createMockRecipients(1),
          userId: `complexity_test_${complexity}`
        };

        const { result, time } = await measureExecutionTime(
          () => polishEngine.polishEmail(request),
          `润色（${complexity}复杂度）`
        );
        
        results.push({
          complexity,
          time,
          success: result.success,
          contentLength: originalContent.length
        });
        
        expect(result.success).toBe(true);
        expect(time).toBeLessThan(15000); // 即使复杂邮件也不应超过15秒
      }
      
      // 验证性能趋势：更复杂的邮件可能需要更多时间
      console.log('不同复杂度邮件润色性能：');
      results.forEach(r => {
        console.log(`  ${r.complexity}: ${r.time}ms (${r.contentLength} chars)`);
      });
    });
  });

  describe('错误处理', () => {
    it('应处理无效邮件场景', async () => {
      const request = {
        content: {
          original: '测试内容',
          scenario: 'invalid_scenario' as any // 无效场景
        },
        recipients: createMockRecipients(1),
        userId: 'error_test'
      };

      // 应抛出错误或返回失败结果
      await expect(polishEngine.polishEmail(request)).rejects.toThrow();
    });

    it('应处理空内容', async () => {
      const request = {
        content: {
          original: '',
          scenario: EmailScenario.FORMAL_BUSINESS
        },
        recipients: createMockRecipients(1),
        userId: 'empty_content_test'
      };

      const result = await polishEngine.polishEmail(request);
      
      // 空内容可能仍会返回润色结果（如问候语）
      expect(result.success).toBe(true);
      expect(result.polishedContent.length).toBeGreaterThan(0);
    });

    it('应处理知识库服务不可用', async () => {
      // 创建没有知识库服务的引擎
      const engineWithoutKB = new PolishEngine({
        aiService,
        enableKnowledgeBase: false
      });
      
      const request = {
        content: {
          original: '测试内容',
          scenario: EmailScenario.FORMAL_BUSINESS
        },
        recipients: createMockRecipients(1),
        userId: 'no_kb_test',
        useKnowledgeBase: true // 请求使用知识库，但服务不可用
      };

      const result = await engineWithoutKB.polishEmail(request);
      
      // 应仍然成功润色（降级处理）
      expect(result.success).toBe(true);
    });
  });

  describe('验收标准验证', () => {
    const sampleSize = 5;
    const scenarios = Object.values(EmailScenario);
    
    it('应达到耗时节省≥60%的验收标准', async () => {
      let totalManualTime = 0;
      let totalAITime = 0;
      let passedTests = 0;
      
      for (let i = 0; i < sampleSize; i++) {
        const scenario = scenarios[i % scenarios.length];
        const complexity = i % 3 === 0 ? 'simple' : i % 3 === 1 ? 'medium' : 'complex';
        const originalContent = generateTestEmail(scenario, complexity);
        
        const request = {
          content: {
            original: originalContent,
            scenario
          },
          recipients: createMockRecipients(1),
          userId: `acceptance_test_${i}`
        };

        // 测量AI润色时间
        const { result, time: aiTime } = await measureExecutionTime(
          () => polishEngine.polishEmail(request),
          `验收测试 ${i+1}`
        );
        
        if (!result.success) continue;
        
        // 估计人工撰写时间
        const manualTime = estimateManualWritingTime(originalContent);
        
        // 计算节省比例
        const savings = calculateTimeSavings(manualTime, aiTime);
        
        totalManualTime += manualTime;
        totalAITime += aiTime;
        
        if (savings.percentage >= 60) {
          passedTests++;
        }
        
        console.log(`测试 ${i+1} (${scenario}, ${complexity}): 节省 ${savings.percentage.toFixed(1)}%`);
      }
      
      const overallSavings = calculateTimeSavings(totalManualTime, totalAITime);
      
      console.log(`\n验收标准验证结果：`);
      console.log(`- 总测试数: ${sampleSize}`);
      console.log(`- 通过测试数: ${passedTests}`);
      console.log(`- 总体耗时节省: ${overallSavings.percentage.toFixed(1)}%`);
      
      // 验收标准：至少80%的测试达到60%节省，且总体节省≥60%
      const passRate = (passedTests / sampleSize) * 100;
      expect(passRate).toBeGreaterThanOrEqual(80);
      expect(overallSavings.percentage).toBeGreaterThanOrEqual(60);
    });

    it('润色质量应达到基本要求', async () => {
      let totalQualityScore = 0;
      let testCount = 0;
      
      for (const scenario of scenarios.slice(0, 3)) { // 测试前3个场景
        const originalContent = generateTestEmail(scenario, 'medium');
        
        const request = {
          content: {
            original: originalContent,
            scenario
          },
          recipients: createMockRecipients(1),
          userId: `quality_test_${scenario}`
        };

        const result = await polishEngine.polishEmail(request);
        
        if (!result.success) continue;
        
        const quality = evaluatePolishQuality(originalContent, result.polishedContent);
        totalQualityScore += quality.score;
        testCount++;
        
        console.log(`质量测试 ${scenario}: 得分 ${quality.score.toFixed(2)}, 改进: ${quality.improvements.join(', ')}`);
      }
      
      const averageScore = totalQualityScore / testCount;
      
      console.log(`\n质量评估结果：`);
      console.log(`- 平均质量得分: ${averageScore.toFixed(2)}`);
      console.log(`- 期望得分: ≥0.6`);
      
      expect(averageScore).toBeGreaterThanOrEqual(0.6);
    });
  });
});