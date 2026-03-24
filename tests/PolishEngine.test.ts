/**
 * PolishEngine单元测试
 */

import { PolishEngine } from '@/services/PolishEngine';
import { AIService } from '@/services/AIService';
import { KnowledgeBaseService } from '@/services/KnowledgeBaseService';
import { EmailScenario, PolishRequest, PolishResult } from '@/types';
import { generateTestEmail, createMockRecipients } from './test-utils';

// Mock依赖
jest.mock('@/services/AIService');
jest.mock('@/services/KnowledgeBaseService');

describe('PolishEngine', () => {
  let polishEngine: PolishEngine;
  let mockAIService: jest.Mocked<AIService>;
  let mockKnowledgeBaseService: jest.Mocked<KnowledgeBaseService>;

  beforeEach(() => {
    // 创建mock实例
    mockAIService = new AIService({
      apiKey: 'test-key',
      apiBaseUrl: 'https://test.api',
      model: 'gpt-4'
    }) as jest.Mocked<AIService>;
    
    mockKnowledgeBaseService = new KnowledgeBaseService({
      storageType: 'filesystem'
    }) as jest.Mocked<KnowledgeBaseService>;

    // 设置默认mock行为
    mockAIService.polishEmail.mockResolvedValue({
      content: '润色后的邮件内容',
      usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
      finishReason: 'stop'
    });

    mockKnowledgeBaseService.getRelevantDocuments.mockResolvedValue([]);
    mockKnowledgeBaseService.initialize.mockResolvedValue();

    // 创建PolishEngine实例
    polishEngine = new PolishEngine({
      aiService: mockAIService,
      knowledgeBaseService: mockKnowledgeBaseService,
      enableKnowledgeBase: true,
      cacheEnabled: false // 测试时禁用缓存
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('polishEmail', () => {
    const baseRequest: PolishRequest = {
      content: {
        original: '原始邮件内容',
        scenario: EmailScenario.FORMAL_BUSINESS
      },
      recipients: createMockRecipients(1),
      userId: 'test_user_001'
    };

    it('应正确润色邮件', async () => {
      const request = { ...baseRequest };
      const result = await polishEngine.polishEmail(request);

      expect(result.success).toBe(true);
      expect(result.originalContent).toBe(request.content.original);
      expect(result.polishedContent).toBe('润色后的邮件内容');
      expect(result.polishTime).toBeGreaterThan(0);
      expect(result.metadata.scenario).toBe(EmailScenario.FORMAL_BUSINESS);
      
      // 验证AI服务被调用
      expect(mockAIService.polishEmail).toHaveBeenCalledTimes(1);
      const callArgs = mockAIService.polishEmail.mock.calls[0][0];
      expect(callArgs.promptTemplate).toBeDefined();
      expect(callArgs.variables.originalContent).toBe(request.content.original);
    });

    it('应使用知识库当启用时', async () => {
      // 设置知识库返回文档
      mockKnowledgeBaseService.getRelevantDocuments.mockResolvedValue([
        {
          id: 'doc1',
          name: '公司邮件规范',
          type: 'standard',
          content: '邮件应使用尊称',
          tags: ['规范', '商务'],
          relevanceScore: 0.8
        }
      ]);

      const request = { ...baseRequest, useKnowledgeBase: true };
      await polishEngine.polishEmail(request);

      // 验证知识库被查询
      expect(mockKnowledgeBaseService.getRelevantDocuments).toHaveBeenCalledWith(
        request.content.original,
        request.content.scenario
      );
      
      // 验证AI调用包含了知识库上下文
      const callArgs = mockAIService.polishEmail.mock.calls[0][0];
      expect(callArgs.useKnowledgeBase).toBe(true);
      expect(callArgs.knowledgeContext).toContain('公司邮件规范');
    });

    it('应缓存结果当启用缓存时', async () => {
      // 启用缓存
      const cachedEngine = new PolishEngine({
        aiService: mockAIService,
        knowledgeBaseService: mockKnowledgeBaseService,
        cacheEnabled: true
      });

      const request = { ...baseRequest };
      
      // 第一次调用
      const result1 = await cachedEngine.polishEmail(request);
      expect(mockAIService.polishEmail).toHaveBeenCalledTimes(1);
      
      // 第二次调用相同内容应使用缓存
      const result2 = await cachedEngine.polishEmail(request);
      expect(mockAIService.polishEmail).toHaveBeenCalledTimes(1); // 没有额外调用
      expect(result2.polishedContent).toBe(result1.polishedContent);
    });

    it('应处理不同邮件场景', async () => {
      const scenarios = Object.values(EmailScenario);
      
      for (const scenario of scenarios) {
        const request = {
          ...baseRequest,
          content: {
            original: generateTestEmail(scenario, 'medium'),
            scenario
          }
        };

        await polishEngine.polishEmail(request);
        
        // 验证AI服务被调用时使用了正确的场景Prompt
        const callArgs = mockAIService.polishEmail.mock.calls[mockAIService.polishEmail.mock.calls.length - 1][0];
        expect(callArgs.promptTemplate.scenario).toBe(scenario);
        
        // 重置mock为下一次迭代
        mockAIService.polishEmail.mockClear();
      }
    });

    it('应处理自定义场景配置', async () => {
      const request = {
        ...baseRequest,
        scenarioConfig: {
          id: 1,
          type: EmailScenario.FORMAL_BUSINESS,
          name: '自定义商务沟通',
          description: '自定义场景',
          toneRequirement: '正式且友好',
          formatRequirement: '标准商务格式',
          keyPoints: ['报价', '时间表', '交付物'],
          avoidRedundancy: ['重复表述', '模糊用语'],
          promptTemplate: ''
        }
      };

      await polishEngine.polishEmail(request);
      
      // 验证AI服务被调用
      expect(mockAIService.polishEmail).toHaveBeenCalledTimes(1);
      const callArgs = mockAIService.polishEmail.mock.calls[0][0];
      expect(callArgs.variables.keyPoints).toBeDefined();
    });

    it('应处理AI服务失败', async () => {
      mockAIService.polishEmail.mockRejectedValue(new Error('AI服务不可用'));
      
      await expect(polishEngine.polishEmail(baseRequest)).rejects.toThrow('AI服务不可用');
    });
  });

  describe('repolishEmail', () => {
    it('应使用应急Prompt进行二次优化', async () => {
      const currentContent = '当前邮件内容';
      const emergencyPromptId = 'emergency_concise';
      
      const result = await polishEngine.repolishEmail(currentContent, emergencyPromptId);
      
      expect(result.success).toBe(true);
      expect(result.originalContent).toBe(currentContent);
      expect(result.polishedContent).toBe('润色后的邮件内容');
      expect(result.metadata.promptUsed).toBe(emergencyPromptId);
      expect(result.changes.toneImproved).toBe(true);
      
      // 验证AI服务被调用
      expect(mockAIService.polishEmail).toHaveBeenCalledTimes(1);
      const callArgs = mockAIService.polishEmail.mock.calls[0][0];
      expect(callArgs.promptTemplate.id).toBe(emergencyPromptId);
    });

    it('应处理语气调整应急Prompt', async () => {
      const currentContent = '当前邮件内容';
      const emergencyPromptId = 'emergency_tone_adjust';
      const additionalRequirements = '使语气更柔和';
      
      const result = await polishEngine.repolishEmail(
        currentContent, 
        emergencyPromptId, 
        additionalRequirements
      );
      
      expect(result.success).toBe(true);
      expect(result.changes.toneImproved).toBe(true);
    });

    it('应处理无效应急Prompt', async () => {
      const currentContent = '当前邮件内容';
      const invalidPromptId = 'invalid_prompt';
      
      await expect(polishEngine.repolishEmail(currentContent, invalidPromptId))
        .rejects.toThrow(`未找到应急Prompt: ${invalidPromptId}`);
    });
  });

  describe('缓存管理', () => {
    it('应生成正确的缓存键', () => {
      const request = {
        content: {
          original: '相同内容',
          scenario: EmailScenario.FORMAL_BUSINESS
        },
        recipients: createMockRecipients(1),
        userId: 'user1'
      };

      // 使用私有方法测试（通过any绕过类型检查）
      const engine = polishEngine as any;
      const key1 = engine.generateCacheKey(request);
      const key2 = engine.generateCacheKey(request);
      
      expect(key1).toBe(key2); // 相同请求生成相同键
      
      // 不同用户生成不同键
      const requestDifferentUser = { ...request, userId: 'user2' };
      const key3 = engine.generateCacheKey(requestDifferentUser);
      expect(key1).not.toBe(key3);
      
      // 不同内容生成不同键
      const requestDifferentContent = {
        ...request,
        content: { ...request.content, original: '不同内容' }
      };
      const key4 = engine.generateCacheKey(requestDifferentContent);
      expect(key1).not.toBe(key4);
    });

    it('应清除缓存', () => {
      const engine = polishEngine as any;
      
      // 添加一些缓存
      engine.cache.set('key1', { polishedContent: '内容1' });
      engine.cache.set('key2', { polishedContent: '内容2' });
      expect(engine.cache.size).toBe(2);
      
      // 清除缓存
      polishEngine.clearCache();
      expect(engine.cache.size).toBe(0);
    });
  });

  describe('引擎状态', () => {
    it('应返回正确的服务状态', () => {
      mockAIService.getStatus.mockReturnValue({
        initialized: true,
        model: 'gpt-4',
        baseUrl: 'https://test.api',
        available: true
      });

      const status = polishEngine.getStatus();
      
      expect(status.aiServiceAvailable).toBe(true);
      expect(status.knowledgeBaseAvailable).toBe(true);
      expect(status.cacheSize).toBe(0);
      expect(status.config.enableKnowledgeBase).toBe(true);
      expect(status.config.enableHistoryAnalysis).toBe(true);
      expect(status.config.cacheEnabled).toBe(false);
    });
  });
});