/**
 * AIService单元测试
 */

import { AIService } from '@/services/AIService';
import { SCENARIO_PROMPTS, UNIVERSAL_PROMPT, EMERGENCY_PROMPTS } from '@/prompts';
import { EmailScenario } from '@/types';

// Mock OpenCode AI SDK
jest.mock('@opencode-ai/sdk', () => ({
  createClient: jest.fn()
}));

// Mock console to reduce noise
const originalConsoleLog = console.log;
const originalConsoleWarn = console.warn;
const originalConsoleError = console.error;

beforeAll(() => {
  console.log = jest.fn();
  console.warn = jest.fn();
  console.error = jest.fn();
});

afterAll(() => {
  console.log = originalConsoleLog;
  console.warn = originalConsoleWarn;
  console.error = originalConsoleError;
});

describe('AIService', () => {
  let aiService: AIService;
  let mockClient: any;

  const baseConfig = {
    apiKey: 'test-api-key',
    apiBaseUrl: 'https://api.opencode.ai/v1',
    model: 'gpt-4'
  };

  beforeEach(() => {
    // 重置所有mock
    jest.clearAllMocks();
    
    // 设置mock client
    mockClient = {
      chat: {
        completions: {
          create: jest.fn()
        }
      }
    };
    
    const { createClient } = require('@opencode-ai/sdk');
    createClient.mockReturnValue(mockClient);
    
    // 创建AIService实例
    aiService = new AIService(baseConfig);
  });

  describe('构造函数和初始化', () => {
    it('应使用提供的配置初始化', () => {
      const config = {
        apiKey: 'custom-key',
        apiBaseUrl: 'https://custom.api',
        model: 'gpt-3.5-turbo',
        timeout: 5000,
        maxRetries: 5
      };
      
      const service = new AIService(config);
      
      // 验证客户端已创建
      const { createClient } = require('@opencode-ai/sdk');
      expect(createClient).toHaveBeenCalledWith({
        apiKey: config.apiKey,
        baseURL: config.apiBaseUrl
      });
    });

    it('应处理SDK初始化失败', () => {
      const { createClient } = require('@opencode-ai/sdk');
      createClient.mockImplementation(() => {
        throw new Error('SDK加载失败');
      });
      
      // 不应抛出异常
      const service = new AIService(baseConfig);
      expect(service).toBeInstanceOf(AIService);
      expect(console.error).toHaveBeenCalledWith('OpenCode AI客户端初始化失败:', expect.any(Error));
    });
  });

  describe('polishEmail', () => {
    const baseOptions = {
      promptTemplate: UNIVERSAL_PROMPT,
      variables: {
        originalContent: '原始邮件内容',
        recipientNames: '王经理',
        recipientRelationship: '客户',
        customRequirements: '无'
      },
      temperature: 0.7
    };

    it('应成功调用AI进行润色', async () => {
      // 模拟成功的AI响应
      mockClient.chat.completions.create.mockResolvedValue({
        choices: [{
          message: {
            content: '润色后的邮件内容'
          },
          finish_reason: 'stop'
        }],
        usage: {
          prompt_tokens: 100,
          completion_tokens: 200,
          total_tokens: 300
        }
      });

      const result = await aiService.polishEmail(baseOptions);

      expect(result.content).toBe('润色后的邮件内容');
      expect(result.usage).toEqual({
        promptTokens: 100,
        completionTokens: 200,
        totalTokens: 300
      });
      expect(result.finishReason).toBe('stop');
      
      // 验证API调用
      expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(1);
      const apiCall = mockClient.chat.completions.create.mock.calls[0][0];
      expect(apiCall.model).toBe('gpt-4');
      expect(apiCall.messages).toHaveLength(2);
      expect(apiCall.messages[0].role).toBe('system');
      expect(apiCall.messages[1].role).toBe('user');
      expect(apiCall.temperature).toBe(0.7);
    });

    it('应添加知识库上下文到Prompt中', async () => {
      mockClient.chat.completions.create.mockResolvedValue({
        choices: [{
          message: { content: '润色后的邮件内容' },
          finish_reason: 'stop'
        }],
        usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 }
      });

      const options = {
        ...baseOptions,
        useKnowledgeBase: true,
        knowledgeContext: '公司邮件规范：使用尊称，避免口语化'
      };

      await aiService.polishEmail(options);

      const apiCall = mockClient.chat.completions.create.mock.calls[0][0];
      const userPrompt = apiCall.messages[1].content;
      
      expect(userPrompt).toContain('公司邮件规范：使用尊称，避免口语化');
      expect(userPrompt).toContain('请确保润色结果符合以上规范要求。');
    });

    it('应使用降级方案当SDK不可用', async () => {
      // 模拟SDK不可用（客户端为null）
      const { createClient } = require('@opencode-ai/sdk');
      createClient.mockReturnValue(null);
      
      const service = new AIService(baseConfig);
      
      const result = await service.polishEmail(baseOptions);
      
      // 应返回模拟润色结果
      expect(result.content).toBeDefined();
      expect(result.content.length).toBeGreaterThan(0);
      expect(result.usage).toBeDefined();
      expect(result.finishReason).toBe('stop');
    });

    it('应重试失败的AI调用', async () => {
      // 模拟前两次失败，第三次成功
      mockClient.chat.completions.create
        .mockRejectedValueOnce(new Error('网络超时'))
        .mockRejectedValueOnce(new Error('服务器错误'))
        .mockResolvedValueOnce({
          choices: [{
            message: { content: '最终润色结果' },
            finish_reason: 'stop'
          }],
          usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 }
        });

      const result = await aiService.polishEmail(baseOptions);

      expect(result.content).toBe('最终润色结果');
      expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(3);
      
      // 验证重试间隔（指数退避）
      expect(console.warn).toHaveBeenCalledWith('AI调用尝试 1 失败:', '网络超时');
      expect(console.warn).toHaveBeenCalledWith('AI调用尝试 2 失败:', '服务器错误');
    });

    it('应在重试次数用尽后抛出错误', async () => {
      const error = new Error('持续失败');
      mockClient.chat.completions.create.mockRejectedValue(error);

      await expect(aiService.polishEmail(baseOptions))
        .rejects.toThrow(`AI调用失败，已重试${baseConfig.maxRetries}次: ${error.message}`);
      
      expect(mockClient.chat.completions.create).toHaveBeenCalledTimes(baseConfig.maxRetries || 3);
    });

    it('应处理不同场景的Prompt模板', async () => {
      mockClient.chat.completions.create.mockResolvedValue({
        choices: [{
          message: { content: '场景润色结果' },
          finish_reason: 'stop'
        }],
        usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 }
      });

      const scenarios = Object.values(EmailScenario);
      
      for (const scenario of scenarios) {
        const promptTemplate = SCENARIO_PROMPTS[scenario];
        const options = {
          ...baseOptions,
          promptTemplate
        };

        await aiService.polishEmail(options);
        
        const apiCall = mockClient.chat.completions.create.mock.calls[
          mockClient.chat.completions.create.mock.calls.length - 1
        ][0];
        
        expect(apiCall.messages[1].content).toContain(scenario);
        
        // 清除mock调用记录以便下一次迭代
        mockClient.chat.completions.create.mockClear();
      }
    });
  });

  describe('模拟润色逻辑', () => {
    it('当SDK不可用时应使用模拟润色', async () => {
      const { createClient } = require('@opencode-ai/sdk');
      createClient.mockReturnValue(null);
      
      const service = new AIService(baseConfig);
      
      const options = {
        promptTemplate: SCENARIO_PROMPTS[EmailScenario.FORMAL_BUSINESS],
        variables: {
          originalContent: '王经理，我们需要数据和报价。',
          recipientNames: '王经理'
        }
      };

      const result = await service.polishEmail(options);
      
      // 模拟润色应添加标准开头和结尾
      expect(result.content).toContain('尊敬的相关人员');
      expect(result.content).toContain('此致');
      expect(result.usage).toBeDefined();
    });

    it('应根据不同场景调整模拟润色', async () => {
      const { createClient } = require('@opencode-ai/sdk');
      createClient.mockReturnValue(null);
      
      const service = new AIService(baseConfig);
      
      // 测试正式商务场景
      const formalOptions = {
        promptTemplate: SCENARIO_PROMPTS[EmailScenario.FORMAL_BUSINESS],
        variables: {
          originalContent: '需要报价',
          recipientNames: '客户'
        }
      };
      
      const formalResult = await service.polishEmail(formalOptions);
      expect(formalResult.content).toContain('期待您的回复');
      
      // 测试内部协作场景
      const internalOptions = {
        promptTemplate: SCENARIO_PROMPTS[EmailScenario.INTERNAL_COLLABORATION],
        variables: {
          originalContent: '请提供数据',
          recipientNames: '小李'
        }
      };
      
      const internalResult = await service.polishEmail(internalOptions);
      expect(internalResult.content).toContain('麻烦');
      
      // 测试向上汇报场景
      const upwardOptions = {
        promptTemplate: SCENARIO_PROMPTS[EmailScenario.UPWARD_REPORTING],
        variables: {
          originalContent: '项目需要延期',
          recipientNames: '领导'
        }
      };
      
      const upwardResult = await service.polishEmail(upwardOptions);
      expect(upwardResult.content).toContain('领导：');
      expect(upwardResult.content).toContain('请批示');
    });
  });

  describe('validate', () => {
    it('应验证AI服务可用性（成功）', async () => {
      mockClient.chat.completions.create.mockResolvedValue({
        choices: [{
          message: { content: 'OK' }
        }]
      });

      const isValid = await aiService.validate();
      
      expect(isValid).toBe(true);
      expect(mockClient.chat.completions.create).toHaveBeenCalledWith({
        model: baseConfig.model,
        messages: [{ role: 'user', content: '请回复"OK"' }],
        max_tokens: 10
      });
    });

    it('应验证AI服务可用性（失败）', async () => {
      mockClient.chat.completions.create.mockRejectedValue(new Error('服务不可用'));

      const isValid = await aiService.validate();
      
      expect(isValid).toBe(false);
      expect(console.error).toHaveBeenCalledWith('AI服务验证失败:', expect.any(Error));
    });

    it('当SDK不可用时应返回true（降级模式）', async () => {
      const { createClient } = require('@opencode-ai/sdk');
      createClient.mockReturnValue(null);
      
      const service = new AIService(baseConfig);
      
      const isValid = await service.validate();
      
      expect(isValid).toBe(true);
      expect(mockClient.chat.completions.create).not.toHaveBeenCalled();
    });
  });

  describe('getStatus', () => {
    it('应返回正确的服务状态（SDK可用）', () => {
      const status = aiService.getStatus();
      
      expect(status.initialized).toBe(true);
      expect(status.model).toBe(baseConfig.model);
      expect(status.baseUrl).toBe(baseConfig.apiBaseUrl);
      expect(status.available).toBe(true);
    });

    it('应返回正确的服务状态（SDK不可用）', () => {
      const { createClient } = require('@opencode-ai/sdk');
      createClient.mockReturnValue(null);
      
      const service = new AIService(baseConfig);
      const status = service.getStatus();
      
      expect(status.initialized).toBe(false);
      expect(status.available).toBe(false);
    });
  });
});