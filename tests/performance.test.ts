/**
 * 性能测试 - 验证邮件润色系统的性能指标和验收标准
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
  evaluatePolishQuality,
  createTestConfig
} from './test-utils';

// 性能测试配置
const PERFORMANCE_CONFIG = {
  warmupRuns: 3,
  testRuns: 10,
  timeout: 30000, // 30秒超时
  acceptableResponseTime: 5000, // 5秒可接受响应时间
  timeSavingsThreshold: 60, // 60%耗时节省验收标准
  qualityScoreThreshold: 0.6 // 质量得分阈值
};

// Mock console to reduce noise
const originalConsoleLog = console.log;
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

beforeAll(() => {
  console.log = jest.fn();
  console.error = jest.fn();
  console.warn = jest.fn();
});

afterAll(() => {
  console.log = originalConsoleLog;
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;
});

describe('性能测试套件', () => {
  let aiService: AIService;
  let knowledgeBaseService: KnowledgeBaseService;
  let polishEngine: PolishEngine;
  
  // 性能测试结果收集
  const performanceResults: any[] = [];

  beforeAll(async () => {
    console.log('初始化性能测试环境...');
    
    // 创建真实的服务实例
    aiService = new AIService({
      apiKey: 'performance-test-key',
      apiBaseUrl: 'https://api.opencode.ai/v1',
      model: 'gpt-4',
      maxRetries: 1 // 性能测试中减少重试
    });

    knowledgeBaseService = new KnowledgeBaseService({
      storageType: 'filesystem'
    });
    await knowledgeBaseService.initialize();

    polishEngine = new PolishEngine({
      aiService,
      knowledgeBaseService,
      enableKnowledgeBase: true,
      cacheEnabled: true // 性能测试中启用缓存以测试缓存效果
    });

    console.log('性能测试环境初始化完成');
  });

  afterEach(() => {
    // 每次测试后清除缓存，避免测试间相互影响
    polishEngine.clearCache();
  });

  afterAll(() => {
    // 输出性能测试摘要
    console.log('\n' + '='.repeat(60));
    console.log('性能测试结果摘要');
    console.log('='.repeat(60));
    
    if (performanceResults.length > 0) {
      const totalTests = performanceResults.length;
      const avgResponseTime = performanceResults.reduce((sum, r) => sum + r.responseTime, 0) / totalTests;
      const avgTimeSavings = performanceResults.reduce((sum, r) => sum + r.timeSavings, 0) / totalTests;
      const avgQualityScore = performanceResults.reduce((sum, r) => sum + r.qualityScore, 0) / totalTests;
      
      const passedResponseTime = performanceResults.filter(r => r.responseTime <= PERFORMANCE_CONFIG.acceptableResponseTime).length;
      const passedTimeSavings = performanceResults.filter(r => r.timeSavings >= PERFORMANCE_CONFIG.timeSavingsThreshold).length;
      const passedQuality = performanceResults.filter(r => r.qualityScore >= PERFORMANCE_CONFIG.qualityScoreThreshold).length;
      
      console.log(`总测试数: ${totalTests}`);
      console.log(`\n响应时间（≤${PERFORMANCE_CONFIG.acceptableResponseTime}ms）:`);
      console.log(`  通过: ${passedResponseTime}/${totalTests} (${(passedResponseTime/totalTests*100).toFixed(1)}%)`);
      console.log(`  平均: ${avgResponseTime.toFixed(0)}ms`);
      
      console.log(`\n耗时节省（≥${PERFORMANCE_CONFIG.timeSavingsThreshold}%）:`);
      console.log(`  通过: ${passedTimeSavings}/${totalTests} (${(passedTimeSavings/totalTests*100).toFixed(1)}%)`);
      console.log(`  平均: ${avgTimeSavings.toFixed(1)}%`);
      
      console.log(`\n质量得分（≥${PERFORMANCE_CONFIG.qualityScoreThreshold}）:`);
      console.log(`  通过: ${passedQuality}/${totalTests} (${(passedQuality/totalTests*100).toFixed(1)}%)`);
      console.log(`  平均: ${avgQualityScore.toFixed(2)}`);
      
      // 验证验收标准
      const meetsResponseTimeStandard = passedResponseTime >= totalTests * 0.9; // 90%测试通过
      const meetsTimeSavingsStandard = passedTimeSavings >= totalTests * 0.8; // 80%测试通过
      const meetsQualityStandard = passedQuality >= totalTests * 0.9; // 90%测试通过
      
      console.log(`\n验收标准验证:`);
      console.log(`  响应时间标准: ${meetsResponseTimeStandard ? '✅ 通过' : '❌ 未通过'}`);
      console.log(`  耗时节省标准: ${meetsTimeSavingsStandard ? '✅ 通过' : '❌ 未通过'}`);
      console.log(`  质量得分标准: ${meetsQualityStandard ? '✅ 通过' : '❌ 未通过'}`);
      
      expect(meetsTimeSavingsStandard).toBe(true);
      expect(meetsQualityStandard).toBe(true);
    }
  });

  describe('基准性能测试', () => {
    // 热身运行
    it('应完成热身运行', async () => {
      console.log(`执行 ${PERFORMANCE_CONFIG.warmupRuns} 次热身运行...`);
      
      for (let i = 0; i < PERFORMANCE_CONFIG.warmupRuns; i++) {
        const scenario = EmailScenario.FORMAL_BUSINESS;
        const originalContent = generateTestEmail(scenario, 'simple');
        
        const request = {
          content: {
            original: originalContent,
            scenario
          },
          recipients: createMockRecipients(1),
          userId: `warmup_${i}`
        };

        try {
          await polishEngine.polishEmail(request);
          console.log(`热身运行 ${i+1} 完成`);
        } catch (error) {
          console.warn(`热身运行 ${i+1} 失败:`, error.message);
        }
      }
      
      console.log('热身运行完成');
    }, PERFORMANCE_CONFIG.timeout);

    // 正式性能测试
    it('应满足响应时间要求', async () => {
      const scenarios = Object.values(EmailScenario);
      const complexities = ['simple', 'medium', 'complex'] as const;
      
      console.log(`开始响应时间性能测试（${PERFORMANCE_CONFIG.testRuns} 次运行）...`);
      
      for (let i = 0; i < PERFORMANCE_CONFIG.testRuns; i++) {
        const scenario = scenarios[i % scenarios.length];
        const complexity = complexities[i % complexities.length];
        
        const originalContent = generateTestEmail(scenario, complexity);
        const manualTime = estimateManualWritingTime(originalContent);
        
        const request = {
          content: {
            original: originalContent,
            scenario
          },
          recipients: createMockRecipients(1 + (i % 3)), // 1-3个收件人
          userId: `perf_test_${i}`
        };

        const startTime = Date.now();
        const result = await polishEngine.polishEmail(request);
        const responseTime = Date.now() - startTime;
        
        // 计算耗时节省
        const savings = calculateTimeSavings(manualTime, responseTime);
        
        // 评估质量
        const quality = evaluatePolishQuality(originalContent, result.polishedContent);
        
        // 记录结果
        const testResult = {
          testId: i,
          scenario,
          complexity,
          responseTime,
          manualTime,
          timeSavings: savings.percentage,
          qualityScore: quality.score,
          passedResponseTime: responseTime <= PERFORMANCE_CONFIG.acceptableResponseTime,
          passedTimeSavings: savings.percentage >= PERFORMANCE_CONFIG.timeSavingsThreshold,
          passedQuality: quality.score >= PERFORMANCE_CONFIG.qualityScoreThreshold
        };
        
        performanceResults.push(testResult);
        
        console.log(`测试 ${i+1}: ${scenario} (${complexity}) - ` +
          `${responseTime}ms, 节省 ${savings.percentage.toFixed(1)}%, 质量 ${quality.score.toFixed(2)}`);
        
        // 验证基本要求
        expect(result.success).toBe(true);
        expect(responseTime).toBeLessThan(PERFORMANCE_CONFIG.timeout);
      }
      
      console.log('响应时间性能测试完成');
    }, PERFORMANCE_CONFIG.timeout * 2);

    it('应验证缓存性能提升', async () => {
      console.log('测试缓存性能提升...');
      
      const scenario = EmailScenario.FORMAL_BUSINESS;
      const originalContent = generateTestEmail(scenario, 'medium');
      
      const request = {
        content: {
          original: originalContent,
          scenario
        },
        recipients: createMockRecipients(1),
        userId: 'cache_test_user'
      };

      // 第一次调用（无缓存）
      const firstCallStart = Date.now();
      const firstResult = await polishEngine.polishEmail(request);
      const firstCallTime = Date.now() - firstCallStart;
      
      // 第二次调用（应有缓存）
      const secondCallStart = Date.now();
      const secondResult = await polishEngine.polishEmail(request);
      const secondCallTime = Date.now() - secondCallStart;
      
      // 验证缓存命中
      expect(secondCallTime).toBeLessThan(firstCallTime * 0.5); // 缓存调用应至少快50%
      expect(secondResult.polishedContent).toBe(firstResult.polishedContent);
      
      console.log(`缓存性能：第一次调用 ${firstCallTime}ms，第二次调用 ${secondCallTime}ms，` +
        `加速 ${((firstCallTime - secondCallTime) / firstCallTime * 100).toFixed(1)}%`);
      
      // 记录缓存性能结果
      performanceResults.push({
        testId: 'cache_performance',
        scenario: 'CACHE_TEST',
        complexity: 'medium',
        responseTime: firstCallTime,
        cachedResponseTime: secondCallTime,
        cacheSpeedup: ((firstCallTime - secondCallTime) / firstCallTime * 100),
        passedResponseTime: true,
        passedTimeSavings: true,
        passedQuality: true
      });
    }, PERFORMANCE_CONFIG.timeout);
  });

  describe('负载测试', () => {
    it('应处理并发请求', async () => {
      const concurrentRequests = 5;
      console.log(`测试 ${concurrentRequests} 个并发请求...`);
      
      const testPromises = [];
      const startTime = Date.now();
      
      for (let i = 0; i < concurrentRequests; i++) {
        const scenario = EmailScenario.FORMAL_BUSINESS;
        const originalContent = generateTestEmail(scenario, 'simple');
        
        const request = {
          content: {
            original: originalContent,
            scenario
          },
          recipients: createMockRecipients(1),
          userId: `concurrent_${i}`
        };
        
        testPromises.push(
          polishEngine.polishEmail(request)
            .then(result => ({
              success: result.success,
              time: Date.now() - startTime
            }))
            .catch(error => ({
              success: false,
              error: error.message,
              time: Date.now() - startTime
            }))
        );
      }
      
      const results = await Promise.all(testPromises);
      const totalTime = Date.now() - startTime;
      
      const successfulRequests = results.filter(r => r.success).length;
      const successRate = (successfulRequests / concurrentRequests) * 100;
      
      console.log(`并发测试完成：${successfulRequests}/${concurrentRequests} 成功 (${successRate}%)，总耗时 ${totalTime}ms`);
      
      // 验证成功率和响应时间
      expect(successRate).toBeGreaterThanOrEqual(80); // 至少80%成功率
      expect(totalTime).toBeLessThan(PERFORMANCE_CONFIG.timeout);
      
      performanceResults.push({
        testId: 'concurrent_load',
        concurrentRequests,
        successfulRequests,
        successRate,
        totalTime,
        passedResponseTime: totalTime < PERFORMANCE_CONFIG.timeout,
        passedTimeSavings: true, // 负载测试不计算节省
        passedQuality: true
      });
    }, PERFORMANCE_CONFIG.timeout * 2);

    it('应处理长时间运行的稳定性', async () => {
      const duration = 10000; // 10秒稳定性测试
      console.log(`执行 ${duration}ms 稳定性测试...`);
      
      const startTime = Date.now();
      let requestCount = 0;
      let successCount = 0;
      const errors: string[] = [];
      
      // 在指定时间内持续发送请求
      while (Date.now() - startTime < duration) {
        requestCount++;
        const scenarioIndex = requestCount % Object.values(EmailScenario).length;
        const scenario = Object.values(EmailScenario)[scenarioIndex];
        const complexity = requestCount % 3 === 0 ? 'simple' : requestCount % 3 === 1 ? 'medium' : 'complex';
        
        const originalContent = generateTestEmail(scenario, complexity);
        
        const request = {
          content: {
            original: originalContent,
            scenario
          },
          recipients: createMockRecipients(1),
          userId: `stability_${requestCount}`
        };
        
        try {
          await polishEngine.polishEmail(request);
          successCount++;
        } catch (error) {
          errors.push(error.message);
          if (errors.length > 5) break; // 错误太多则停止
        }
      }
      
      const totalTime = Date.now() - startTime;
      const successRate = (successCount / requestCount) * 100;
      
      console.log(`稳定性测试完成：${successCount}/${requestCount} 成功 (${successRate.toFixed(1)}%)，` +
        `总耗时 ${totalTime}ms，错误数 ${errors.length}`);
      
      if (errors.length > 0) {
        console.warn(`稳定性测试错误样本：`, errors.slice(0, 3));
      }
      
      expect(successRate).toBeGreaterThanOrEqual(90); // 至少90%成功率
      
      performanceResults.push({
        testId: 'stability_test',
        duration,
        requestCount,
        successCount,
        successRate,
        errorCount: errors.length,
        passedResponseTime: true,
        passedTimeSavings: true,
        passedQuality: true
      });
    }, duration + 5000);
  });

  describe('验收标准详细验证', () => {
    it('应达到SOR文档的耗时节省标准（≥60%）', async () => {
      console.log('验证SOR耗时节省标准（≥60%）...');
      
      const testConfig = createTestConfig();
      const scenarios = testConfig.scenarios;
      const totalRuns = Math.min(10, scenarios.length * 2); // 最多10次测试
      
      let totalManualTime = 0;
      let totalAITime = 0;
      const individualSavings: number[] = [];
      
      for (let i = 0; i < totalRuns; i++) {
        const scenario = scenarios[i % scenarios.length];
        const originalContent = generateTestEmail(scenario, 'medium');
        const manualTime = estimateManualWritingTime(originalContent);
        
        const request = {
          content: {
            original: originalContent,
            scenario
          },
          recipients: createMockRecipients(1),
          userId: `sor_validation_${i}`
        };

        const startTime = Date.now();
        const result = await polishEngine.polishEmail(request);
        const aiTime = Date.now() - startTime;
        
        if (!result.success) continue;
        
        const savings = calculateTimeSavings(manualTime, aiTime);
        
        totalManualTime += manualTime;
        totalAITime += aiTime;
        individualSavings.push(savings.percentage);
        
        console.log(`  测试 ${i+1} (${scenario}): 人工 ${manualTime}ms, AI ${aiTime}ms, 节省 ${savings.percentage.toFixed(1)}%`);
      }
      
      // 计算整体节省比例
      const overallSavings = calculateTimeSavings(totalManualTime, totalAITime);
      
      // 计算通过率（单个测试达到60%节省的比例）
      const passedTests = individualSavings.filter(s => s >= PERFORMANCE_CONFIG.timeSavingsThreshold).length;
      const passRate = (passedTests / individualSavings.length) * 100;
      
      console.log(`\nSOR耗时节省验证结果：`);
      console.log(`  测试总数: ${individualSavings.length}`);
      console.log(`  通过测试: ${passedTests} (${passRate.toFixed(1)}%)`);
      console.log(`  平均节省: ${overallSavings.percentage.toFixed(1)}%`);
      console.log(`  最大节省: ${Math.max(...individualSavings).toFixed(1)}%`);
      console.log(`  最小节省: ${Math.min(...individualSavings).toFixed(1)}%`);
      
      // SOR标准：总体节省≥60% 且 至少80%的测试达到60%节省
      expect(overallSavings.percentage).toBeGreaterThanOrEqual(PERFORMANCE_CONFIG.timeSavingsThreshold);
      expect(passRate).toBeGreaterThanOrEqual(80);
      
      performanceResults.push({
        testId: 'sor_time_savings',
        overallSavings: overallSavings.percentage,
        passRate,
        individualSavings,
        meetsStandard: overallSavings.percentage >= PERFORMANCE_CONFIG.timeSavingsThreshold && passRate >= 80
      });
    }, PERFORMANCE_CONFIG.timeout * 2);

    it('应达到质量要求标准', async () => {
      console.log('验证质量要求标准...');
      
      const scenarios = Object.values(EmailScenario);
      const qualityResults = [];
      
      for (const scenario of scenarios) {
        const originalContent = generateTestEmail(scenario, 'medium');
        
        const request = {
          content: {
            original: originalContent,
            scenario
          },
          recipients: createMockRecipients(1),
          userId: `quality_validation_${scenario}`
        };

        const result = await polishEngine.polishEmail(request);
        
        if (!result.success) continue;
        
        const quality = evaluatePolishQuality(originalContent, result.polishedContent);
        
        qualityResults.push({
          scenario,
          score: quality.score,
          improvements: quality.improvements,
          passed: quality.score >= PERFORMANCE_CONFIG.qualityScoreThreshold
        });
        
        console.log(`  ${scenario}: 得分 ${quality.score.toFixed(2)}, 改进: ${quality.improvements.join(', ')}`);
      }
      
      const passedTests = qualityResults.filter(r => r.passed).length;
      const passRate = (passedTests / qualityResults.length) * 100;
      const averageScore = qualityResults.reduce((sum, r) => sum + r.score, 0) / qualityResults.length;
      
      console.log(`\n质量验证结果：`);
      console.log(`  测试总数: ${qualityResults.length}`);
      console.log(`  通过测试: ${passedTests} (${passRate.toFixed(1)}%)`);
      console.log(`  平均得分: ${averageScore.toFixed(2)}`);
      
      // 质量标准：平均得分≥0.6 且 至少90%的测试达到0.6分
      expect(averageScore).toBeGreaterThanOrEqual(PERFORMANCE_CONFIG.qualityScoreThreshold);
      expect(passRate).toBeGreaterThanOrEqual(90);
      
      performanceResults.push({
        testId: 'quality_validation',
        averageScore,
        passRate,
        qualityResults,
        meetsStandard: averageScore >= PERFORMANCE_CONFIG.qualityScoreThreshold && passRate >= 90
      });
    }, PERFORMANCE_CONFIG.timeout * 2);
  });
});