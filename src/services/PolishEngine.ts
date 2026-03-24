/**
 * 邮件润色引擎
 * 核心润色逻辑，整合Prompt库、AI服务和知识库
 */

import {
  EmailScenario,
  PolishRequest,
  PolishResult,
  EmailScenarioConfig,
  UserContext,
  KnowledgeDocument
} from '@/types';
import {
  getPromptForScenario,
  getUniversalPrompt,
  getEmergencyPrompt,
  renderPrompt
} from '@/prompts';
import { AIService, PolishOptions } from './AIService';
import { KnowledgeBaseService } from './KnowledgeBaseService';

export interface PolishEngineConfig {
  aiService: AIService;
  knowledgeBaseService?: KnowledgeBaseService;
  defaultTemperature?: number;
  enableKnowledgeBase?: boolean;
  enableHistoryAnalysis?: boolean;
  cacheEnabled?: boolean;
}

export class PolishEngine {
  private config: PolishEngineConfig;
  private aiService: AIService;
  private knowledgeBaseService?: KnowledgeBaseService;
  
  // 缓存润色结果（简单实现）
  private cache: Map<string, PolishResult> = new Map();

  constructor(config: PolishEngineConfig) {
    this.config = {
      defaultTemperature: 0.7,
      enableKnowledgeBase: true,
      enableHistoryAnalysis: true,
      cacheEnabled: true,
      ...config
    };
    
    this.aiService = config.aiService;
    this.knowledgeBaseService = config.knowledgeBaseService;
  }

  /**
   * 主润色方法
   */
  async polishEmail(request: PolishRequest): Promise<PolishResult> {
    const startTime = Date.now();
    
    try {
      console.log(`开始润色邮件，场景: ${request.content.scenario}, 用户: ${request.userId}`);
      
      // 1. 检查缓存
      const cacheKey = this.generateCacheKey(request);
      if (this.config.cacheEnabled) {
        const cachedResult = this.cache.get(cacheKey);
        if (cachedResult) {
          console.log('使用缓存结果');
          return cachedResult;
        }
      }
      
      // 2. 准备润色参数
      const polishOptions = await this.preparePolishOptions(request);
      
      // 3. 调用AI服务进行润色
      const aiResponse = await this.aiService.polishEmail(polishOptions);
      
      // 4. 分析润色结果
      const polishResult = this.analyzePolishResult(
        request,
        aiResponse,
        startTime,
        polishOptions
      );
      
      // 5. 缓存结果
      if (this.config.cacheEnabled) {
        this.cache.set(cacheKey, polishResult);
      }
      
      console.log(`邮件润色完成，耗时: ${polishResult.polishTime}ms`);
      
      return polishResult;
    } catch (error) {
      console.error('邮件润色失败:', error);
      throw error;
    }
  }

  /**
   * 二次优化（应急处理）
   */
  async repolishEmail(
    currentContent: string,
    emergencyPromptId: string,
    additionalRequirements?: string
  ): Promise<PolishResult> {
    const startTime = Date.now();
    
    try {
      console.log(`开始二次优化，应急Prompt: ${emergencyPromptId}`);
      
      // 获取应急Prompt
      const emergencyPrompt = getEmergencyPrompt(emergencyPromptId);
      if (!emergencyPrompt) {
        throw new Error(`未找到应急Prompt: ${emergencyPromptId}`);
      }
      
      // 准备变量
      const variables: Record<string, string> = {
        currentContent
      };
      
      if (additionalRequirements) {
        if (emergencyPromptId === 'emergency_tone_adjust') {
          variables.toneAdjustment = additionalRequirements;
        }
      }
      
      // 调用AI服务
      const aiResponse = await this.aiService.polishEmail({
        promptTemplate: emergencyPrompt,
        variables,
        temperature: 0.5 // 二次优化使用较低的温度，更加确定
      });
      
      // 构建结果
      const polishResult: PolishResult = {
        success: true,
        originalContent: currentContent,
        polishedContent: aiResponse.content,
        polishTime: Date.now() - startTime,
        changes: {
          toneImproved: emergencyPromptId.includes('tone'),
          formatFixed: emergencyPromptId.includes('highlight'),
          clarityImproved: true,
          lengthChanged: aiResponse.content.length - currentContent.length
        },
        analysis: {
          improvements: ['通过应急优化Prompt进行了针对性调整'],
          suggestions: ['建议确认调整后的内容是否符合预期'],
          compliance: {
            companyStandards: true,
            scenarioRequirements: true
          }
        },
        metadata: {
          scenario: EmailScenario.FORMAL_BUSINESS, // 应急优化不区分场景
          model: 'emergency_prompt',
          timestamp: new Date(),
          promptUsed: emergencyPromptId
        }
      };
      
      console.log(`二次优化完成，耗时: ${polishResult.polishTime}ms`);
      
      return polishResult;
    } catch (error) {
      console.error('二次优化失败:', error);
      throw error;
    }
  }

  /**
   * 准备润色参数
   */
  private async preparePolishOptions(request: PolishRequest): Promise<PolishOptions> {
    const { content, recipients, scenarioConfig, useKnowledgeBase } = request;
    
    // 选择Prompt模板
    const promptTemplate = scenarioConfig 
      ? this.createCustomPrompt(scenarioConfig)
      : getPromptForScenario(content.scenario);
    
    // 准备变量
    const variables = this.prepareVariables(request);
    
    // 获取知识库上下文
    let knowledgeContext = '';
    if (this.config.enableKnowledgeBase && this.knowledgeBaseService && useKnowledgeBase !== false) {
      try {
        const relevantDocs = await this.knowledgeBaseService.getRelevantDocuments(
          content.original,
          content.scenario
        );
        knowledgeContext = this.formatKnowledgeContext(relevantDocs);
      } catch (error) {
        console.warn('知识库查询失败，继续无知识库润色:', error);
      }
    }
    
    // 构建AI调用选项
    const options: PolishOptions = {
      promptTemplate,
      variables,
      temperature: this.config.defaultTemperature,
      useKnowledgeBase: !!knowledgeContext,
      knowledgeContext
    };
    
    return options;
  }

  /**
   * 准备Prompt变量
   */
  private prepareVariables(request: PolishRequest): Record<string, string> {
    const { content, recipients } = request;
    
    const variables: Record<string, string> = {
      originalContent: content.original,
      recipientNames: recipients.map(r => r.name).join('、'),
      recipientRelationship: recipients.map(r => r.relationship || '同事').join('、'),
      customRequirements: content.customRequirements || '无'
    };
    
    // 根据场景添加额外变量
    if (request.scenarioConfig) {
      variables.keyPoints = request.scenarioConfig.keyPoints.join('、');
      variables.actionItems = '请尽快处理';
    }
    
    // 如果有邮件主题
    if (content.subject) {
      variables.communicationPurpose = content.subject;
    }
    
    return variables;
  }

  /**
   * 根据场景配置创建自定义Prompt
   */
  private createCustomPrompt(config: EmailScenarioConfig): any {
    // 这里可以基于场景配置动态生成Prompt
    // 简化实现：使用现有Prompt模板，注入配置信息
    const basePrompt = getPromptForScenario(config.type as EmailScenario);
    
    return {
      ...basePrompt,
      variables: {
        ...basePrompt.variables,
        toneRequirement: {
          ...basePrompt.variables.toneRequirement,
          defaultValue: config.toneRequirement
        },
        formatRequirement: {
          ...basePrompt.variables.formatRequirement,
          defaultValue: config.formatRequirement
        }
      }
    };
  }

  /**
   * 格式化知识库上下文
   */
  private formatKnowledgeContext(documents: KnowledgeDocument[]): string {
    if (!documents || documents.length === 0) {
      return '';
    }
    
    const relevantDocs = documents
      .filter(doc => doc.relevanceScore && doc.relevanceScore > 0.5)
      .slice(0, 3); // 最多使用3个最相关的文档
    
    if (relevantDocs.length === 0) {
      return '';
    }
    
    const contextLines = relevantDocs.map(doc => {
      return `• ${doc.name} (${doc.type}): ${doc.content.substring(0, 200)}...`;
    });
    
    return contextLines.join('\n');
  }

  /**
   * 分析润色结果
   */
  private analyzePolishResult(
    request: PolishRequest,
    aiResponse: any,
    startTime: number,
    options: PolishOptions
  ): PolishResult {
    const originalLength = request.content.original.length;
    const polishedLength = aiResponse.content.length;
    const lengthChange = polishedLength - originalLength;
    
    // 简单分析润色效果
    const improvements: string[] = [];
    const suggestions: string[] = [];
    
    if (lengthChange > 50) {
      improvements.push('丰富了表达内容，使邮件更加完整');
    } else if (lengthChange < -50) {
      improvements.push('精简了表达，使邮件更加简洁');
    } else {
      improvements.push('保持了适当的篇幅');
    }
    
    // 检查是否包含标准邮件元素
    const hasGreeting = aiResponse.content.includes('尊敬') || aiResponse.content.includes('您好');
    const hasClosing = aiResponse.content.includes('此致') || aiResponse.content.includes('敬礼') || aiResponse.content.includes('谢谢');
    
    if (hasGreeting && hasClosing) {
      improvements.push('包含了完整的邮件格式（问候语和落款）');
    } else {
      suggestions.push('建议补充完整的邮件格式元素');
    }
    
    // 构建结果对象
    const polishResult: PolishResult = {
      success: true,
      originalContent: request.content.original,
      polishedContent: aiResponse.content,
      polishTime: Date.now() - startTime,
      changes: {
        toneImproved: true, // 假设AI总是改进了语气
        formatFixed: hasGreeting && hasClosing,
        clarityImproved: polishedLength > originalLength * 0.8, // 保持大部分原意
        lengthChanged: lengthChange
      },
      analysis: {
        improvements,
        suggestions,
        compliance: {
          companyStandards: true, // 假设符合（实际需要更复杂的检查）
          scenarioRequirements: true
        }
      },
      metadata: {
        scenario: request.content.scenario,
        model: this.aiService.getStatus().model,
        timestamp: new Date(),
        promptUsed: options.promptTemplate.id
      }
    };
    
    return polishResult;
  }

  /**
   * 生成缓存键
   */
  private generateCacheKey(request: PolishRequest): string {
    // 简单的缓存键生成：内容哈希 + 场景 + 用户
    const contentHash = this.simpleHash(request.content.original);
    return `${contentHash}_${request.content.scenario}_${request.userId}`;
  }

  /**
   * 简单哈希函数
   */
  private simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // 转换为32位整数
    }
    return Math.abs(hash).toString(16);
  }

  /**
   * 清除缓存
   */
  clearCache(): void {
    this.cache.clear();
    console.log('润色缓存已清除');
  }

  /**
   * 获取引擎状态
   */
  getStatus(): {
    aiServiceAvailable: boolean;
    knowledgeBaseAvailable: boolean;
    cacheSize: number;
    config: {
      enableKnowledgeBase: boolean;
      enableHistoryAnalysis: boolean;
      cacheEnabled: boolean;
    };
  } {
    return {
      aiServiceAvailable: this.aiService.getStatus().available,
      knowledgeBaseAvailable: !!this.knowledgeBaseService,
      cacheSize: this.cache.size,
      config: {
        enableKnowledgeBase: this.config.enableKnowledgeBase!,
        enableHistoryAnalysis: this.config.enableHistoryAnalysis!,
        cacheEnabled: this.config.cacheEnabled!
      }
    };
  }
}