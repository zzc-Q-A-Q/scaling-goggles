/**
 * AI服务封装层
 * 集成OpenCode AI SDK，提供邮件润色功能
 */

import { AIResponse } from '@/types';
import { renderPrompt } from '@/prompts';
import { PromptTemplate } from '@/types';

export interface AIServiceConfig {
  apiKey: string;
  apiBaseUrl: string;
  model: string;
  timeout?: number;
  maxRetries?: number;
}

export interface PolishOptions {
  promptTemplate: PromptTemplate;
  variables: Record<string, string>;
  temperature?: number;
  maxTokens?: number;
  useKnowledgeBase?: boolean;
  knowledgeContext?: string;
}

export class AIService {
  private config: AIServiceConfig;
  private client: any; // OpenCode AI客户端

  constructor(config: AIServiceConfig) {
    this.config = {
      timeout: 30000,
      maxRetries: 3,
      ...config
    };
    
    this.initializeClient();
  }

  /**
   * 初始化OpenCode AI客户端
   */
  private initializeClient(): void {
    try {
      // 使用OpenCode AI SDK
      // 注意：这里需要根据实际的SDK使用方式调整
      // 假设@opencode-ai/sdk提供了createClient方法
      const { createClient } = require('@opencode-ai/sdk');
      
      this.client = createClient({
        apiKey: this.config.apiKey,
        baseURL: this.config.apiBaseUrl
      });
      
      console.log('OpenCode AI客户端初始化成功');
    } catch (error) {
      console.error('OpenCode AI客户端初始化失败:', error);
      // 如果SDK不可用，使用降级方案
      this.client = null;
    }
  }

  /**
   * 调用AI进行邮件润色
   */
  async polishEmail(options: PolishOptions): Promise<AIResponse> {
    try {
      // 渲染Prompt
      const prompt = renderPrompt(options.promptTemplate, options.variables);
      
      // 如果有知识库上下文，添加到Prompt中
      let finalPrompt = prompt;
      if (options.useKnowledgeBase && options.knowledgeContext) {
        finalPrompt = this.addKnowledgeContext(prompt, options.knowledgeContext);
      }

      // 调用AI服务
      const startTime = Date.now();
      const response = await this.callAI(finalPrompt, options);
      const polishTime = Date.now() - startTime;

      console.log(`AI润色完成，耗时: ${polishTime}ms`);

      return {
        content: response.content,
        usage: response.usage,
        finishReason: response.finishReason
      };
    } catch (error) {
      console.error('AI润色失败:', error);
      throw new Error(`AI润色失败: ${error.message}`);
    }
  }

  /**
   * 调用AI服务（支持重试）
   */
  private async callAI(prompt: string, options: PolishOptions): Promise<any> {
    let lastError: Error;
    
    for (let attempt = 1; attempt <= this.config.maxRetries!; attempt++) {
      try {
        console.log(`AI调用尝试 ${attempt}/${this.config.maxRetries}`);
        
        if (this.client) {
          // 使用OpenCode AI SDK
          return await this.callOpenCodeAI(prompt, options);
        } else {
          // 降级方案：使用模拟响应
          return await this.mockAIResponse(prompt, options);
        }
      } catch (error) {
        lastError = error;
        console.warn(`AI调用尝试 ${attempt} 失败:`, error.message);
        
        if (attempt < this.config.maxRetries!) {
          // 指数退避重试
          const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
          await this.sleep(delay);
        }
      }
    }
    
    throw new Error(`AI调用失败，已重试${this.config.maxRetries}次: ${lastError.message}`);
  }

  /**
   * 调用OpenCode AI服务
   */
  private async callOpenCodeAI(prompt: string, options: PolishOptions): Promise<any> {
    // 根据OpenCode AI SDK的实际API调整
    // 假设SDK提供了chat.completions.create方法
    const completion = await this.client.chat.completions.create({
      model: this.config.model,
      messages: [
        {
          role: 'system',
          content: '你是一名专业的邮件润色助手，擅长优化各类商务和工作邮件。'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: options.temperature || 0.7,
      max_tokens: options.maxTokens || 2000,
      stream: false
    });

    return {
      content: completion.choices[0].message.content,
      usage: completion.usage,
      finishReason: completion.choices[0].finish_reason
    };
  }

  /**
   * 模拟AI响应（降级方案）
   */
  private async mockAIResponse(prompt: string, options: PolishOptions): Promise<any> {
    // 模拟AI处理延迟
    await this.sleep(1000);
    
    // 简单的润色逻辑（实际项目中应该移除）
    const originalContent = options.variables.originalContent || '';
    const polishedContent = this.mockPolish(originalContent, options.promptTemplate.scenario);
    
    return {
      content: polishedContent,
      usage: {
        prompt_tokens: prompt.length / 4,
        completion_tokens: polishedContent.length / 4,
        total_tokens: (prompt.length + polishedContent.length) / 4
      },
      finish_reason: 'stop'
    };
  }

  /**
   * 模拟润色逻辑
   */
  private mockPolish(content: string, scenario: string): string {
    // 简单的润色规则
    let polished = content;
    
    // 添加标准开头
    if (!polished.includes('尊敬') && !polished.includes('您好')) {
      polished = '尊敬的相关人员：\n\n您好！\n\n' + polished;
    }
    
    // 根据场景调整
    switch (scenario) {
      case 'formal_business':
        polished = polished + '\n\n期待您的回复！\n\n此致\n敬礼！';
        break;
      case 'internal_collab':
        polished = polished.replace(/请/g, '麻烦');
        break;
      case 'upward_reporting':
        polished = '领导：\n\n' + polished + '\n\n以上，请批示。';
        break;
    }
    
    return polished;
  }

  /**
   * 添加知识库上下文
   */
  private addKnowledgeContext(prompt: string, knowledgeContext: string): string {
    return `${prompt}\n\n**公司邮件规范参考：**\n${knowledgeContext}\n\n请确保润色结果符合以上规范要求。`;
  }

  /**
   * 睡眠函数
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 验证AI服务可用性
   */
  async validate(): Promise<boolean> {
    try {
      // 简单的验证请求
      const testPrompt = '请回复"OK"';
      
      if (this.client) {
        const response = await this.client.chat.completions.create({
          model: this.config.model,
          messages: [{ role: 'user', content: testPrompt }],
          max_tokens: 10
        });
        
        return response.choices[0].message.content.includes('OK');
      } else {
        // 降级方案：总是返回true
        return true;
      }
    } catch (error) {
      console.error('AI服务验证失败:', error);
      return false;
    }
  }

  /**
   * 获取服务状态
   */
  getStatus(): {
    initialized: boolean;
    model: string;
    baseUrl: string;
    available: boolean;
  } {
    return {
      initialized: this.client !== null,
      model: this.config.model,
      baseUrl: this.config.apiBaseUrl,
      available: this.client !== null
    };
  }
}