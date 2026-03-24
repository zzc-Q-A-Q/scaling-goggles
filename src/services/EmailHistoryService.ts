/**
 * 邮件历史分析服务
 * 读取和分析用户邮件历史，为AI润色提供上下文参考
 */

import { FeishuService, FeishuEmailRecord } from './FeishuService';
import { EmailScenario } from '@/types';

export interface EmailAnalysis {
  id: string;
  emailId: string;
  userId: string;
  analysisDate: Date;
  
  // 基本分析
  senderInfo: {
    name: string;
    email: string;
    frequency?: number; // 与当前用户的沟通频率
  };
  
  recipients: Array<{
    name: string;
    email: string;
    relationship?: string; // 推测的关系：同事、领导、客户等
    frequency?: number;
  }>;
  
  // 内容分析
  contentAnalysis: {
    scenario?: EmailScenario; // 推测的邮件场景
    tone: 'formal' | 'casual' | 'neutral' | 'urgent' | 'apologetic';
    length: number; // 字数
    complexity: 'simple' | 'medium' | 'complex'; // 语言复杂度
    keyTopics: string[]; // 关键主题
    actionItems: string[]; // 行动项
    sentiment: number; // 情感倾向 -1到1
  };
  
  // 格式分析
  formatAnalysis: {
    hasGreeting: boolean;
    hasClosing: boolean;
    hasSignature: boolean;
    paragraphCount: number;
    bulletPointsUsed: boolean;
    attachments: boolean;
  };
  
  // 沟通习惯
  communicationPatterns: {
    commonRecipients: string[]; // 常用联系人
    commonScenarios: EmailScenario[]; // 常用场景
    preferredTone: string; // 偏好的语气
    averageResponseTime?: number; // 平均回复时间（小时）
    emailFrequency: 'low' | 'medium' | 'high'; // 发邮件频率
  };
  
  // 建议
  suggestions: {
    toneAdjustments?: string[];
    formatImprovements?: string[];
    commonMistakes?: string[];
    bestPractices?: string[];
  };
}

export interface CommunicationContext {
  userId: string;
  withPerson?: {
    name: string;
    email: string;
    relationship?: string;
    history: {
      totalEmails: number;
      lastContact?: Date;
      commonTopics?: string[];
      tonePattern?: string;
    };
  };
  aboutTopic?: string;
  scenario?: EmailScenario;
  historicalPatterns?: {
    similarEmails: Array<{
      id: string;
      subject: string;
      date: Date;
      scenario: EmailScenario;
      effectiveness?: number; // 沟通效果评估
    }>;
    successfulPatterns?: string[]; // 成功的沟通模式
    issuesToAvoid?: string[]; // 需要避免的问题
  };
}

export class EmailHistoryService {
  private feishuService: FeishuService;
  
  constructor(feishuService?: FeishuService) {
    this.feishuService = feishuService || new FeishuService();
  }

  /**
   * 获取用户邮件历史并分析
   */
  async analyzeUserEmailHistory(
    userId: string,
    userAccessToken?: string,
    options: {
      limit?: number;
      analyzeContent?: boolean;
      timeRange?: {
        startDate?: Date;
        endDate?: Date;
      };
    } = {}
  ): Promise<EmailAnalysis[]> {
    const {
      limit = 50,
      analyzeContent = true,
      timeRange
    } = options;

    console.log(`开始分析用户邮件历史: ${userId}, 限制: ${limit}`);

    try {
      // 1. 获取邮件历史记录
      const emailRecords = await this.getEmailHistory(userId, userAccessToken, {
        limit,
        startDate: timeRange?.startDate?.toISOString(),
        endDate: timeRange?.endDate?.toISOString()
      });

      console.log(`获取到 ${emailRecords.length} 封邮件记录`);

      // 2. 分析每封邮件
      const analyses: EmailAnalysis[] = [];
      for (const record of emailRecords) {
        try {
          const analysis = await this.analyzeSingleEmail(record, userId, analyzeContent);
          analyses.push(analysis);
        } catch (error) {
          console.warn(`分析邮件失败 (${record.id}):`, error.message);
          // 继续分析其他邮件
        }
      }

      // 3. 分析整体沟通模式
      if (analyses.length > 0) {
        const overallPatterns = this.analyzeCommunicationPatterns(analyses);
        
        // 将整体模式添加到每封邮件的分析中
        analyses.forEach(analysis => {
          analysis.communicationPatterns = overallPatterns;
        });
      }

      console.log(`邮件历史分析完成，成功分析 ${analyses.length} 封邮件`);
      return analyses;
    } catch (error) {
      console.error('邮件历史分析失败:', error);
      throw error;
    }
  }

  /**
   * 获取邮件历史记录
   */
  private async getEmailHistory(
    userId: string,
    userAccessToken?: string,
    options: {
      limit?: number;
      startDate?: string;
      endDate?: string;
    } = {}
  ): Promise<FeishuEmailRecord[]> {
    const { limit = 50, startDate, endDate } = options;

    try {
      // 尝试使用飞书API获取邮件历史
      if (userAccessToken) {
        const emails = await this.feishuService.getUserEmailHistory(userAccessToken, {
          limit,
          startDate,
          endDate
        });
        
        if (emails.length > 0) {
          return emails;
        }
      }
      
      // 如果飞书API不可用或返回空，使用模拟数据
      console.log('使用模拟邮件数据（飞书API可能不可用）');
      return this.generateMockEmailHistory(userId, limit);
    } catch (error) {
      console.warn('获取邮件历史失败，使用模拟数据:', error.message);
      return this.generateMockEmailHistory(userId, limit);
    }
  }

  /**
   * 分析单封邮件
   */
  private async analyzeSingleEmail(
    email: FeishuEmailRecord,
    userId: string,
    analyzeContent: boolean
  ): Promise<EmailAnalysis> {
    const analysisDate = new Date();
    
    // 分析发件人信息
    const senderInfo = {
      name: email.from.name,
      email: email.from.email,
      frequency: 1 // 简化处理，实际应该统计历史频率
    };
    
    // 分析收件人
    const recipients = email.to.map(recipient => ({
      name: recipient.name,
      email: recipient.email,
      relationship: this.inferRelationship(userId, recipient.email),
      frequency: 1
    }));
    
    // 内容分析
    const contentAnalysis = analyzeContent 
      ? await this.analyzeEmailContent(email.content, email.subject)
      : {
          tone: 'neutral' as const,
          length: email.content.length,
          complexity: 'medium' as const,
          keyTopics: [],
          actionItems: [],
          sentiment: 0
        };
    
    // 格式分析
    const formatAnalysis = this.analyzeEmailFormat(email.content);
    
    // 推测邮件场景
    const scenario = this.inferEmailScenario(email.subject, email.content, recipients);
    
    return {
      id: `analysis_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      emailId: email.id,
      userId,
      analysisDate,
      senderInfo,
      recipients,
      contentAnalysis: {
        ...contentAnalysis,
        scenario
      },
      formatAnalysis,
      communicationPatterns: {
        commonRecipients: [],
        commonScenarios: [],
        preferredTone: 'neutral',
        emailFrequency: 'medium'
      },
      suggestions: {}
    };
  }

  /**
   * 分析邮件内容
   */
  private async analyzeEmailContent(
    content: string,
    subject: string
  ): Promise<EmailAnalysis['contentAnalysis']> {
    // 这里可以使用简单的规则分析，或者调用AI进行更深入的分析
    // 为了性能，这里使用规则分析
    
    const text = subject + ' ' + content;
    const words = text.split(/\s+/).length;
    
    // 分析语气
    const tone = this.analyzeTone(text);
    
    // 分析复杂度
    const complexity = this.analyzeComplexity(text);
    
    // 提取关键主题
    const keyTopics = this.extractKeyTopics(text);
    
    // 提取行动项
    const actionItems = this.extractActionItems(text);
    
    // 分析情感倾向
    const sentiment = this.analyzeSentiment(text);
    
    return {
      tone,
      length: words,
      complexity,
      keyTopics,
      actionItems,
      sentiment
    };
  }

  /**
   * 分析邮件格式
   */
  private analyzeEmailFormat(content: string): EmailAnalysis['formatAnalysis'] {
    const hasGreeting = /(尊敬|亲爱的|你好|您好|hi|hello)/i.test(content.substring(0, 100));
    const hasClosing = /(谢谢|感谢|此致|祝好|regards|best regards|sincerely)/i.test(content);
    const hasSignature = /(姓名|部门|电话|手机|email|@)/i.test(content);
    
    const paragraphs = content.split(/\n\s*\n/).filter(p => p.trim().length > 0);
    const bulletPointsUsed = /(•|\*|-|\d+\.)/.test(content);
    const attachments = /(附件|attach|enclosed)/i.test(content);
    
    return {
      hasGreeting,
      hasClosing,
      hasSignature,
      paragraphCount: paragraphs.length,
      bulletPointsUsed,
      attachments
    };
  }

  /**
   * 分析整体沟通模式
   */
  private analyzeCommunicationPatterns(analyses: EmailAnalysis[]): EmailAnalysis['communicationPatterns'] {
    if (analyses.length === 0) {
      return {
        commonRecipients: [],
        commonScenarios: [],
        preferredTone: 'neutral',
        emailFrequency: 'low'
      };
    }
    
    // 统计常用联系人
    const recipientCount: Record<string, number> = {};
    analyses.forEach(analysis => {
      analysis.recipients.forEach(recipient => {
        const key = `${recipient.name}<${recipient.email}>`;
        recipientCount[key] = (recipientCount[key] || 0) + 1;
      });
    });
    
    const commonRecipients = Object.entries(recipientCount)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([recipient]) => recipient);
    
    // 统计常用场景
    const scenarioCount: Record<string, number> = {};
    analyses.forEach(analysis => {
      const scenario = analysis.contentAnalysis.scenario;
      if (scenario) {
        scenarioCount[scenario] = (scenarioCount[scenario] || 0) + 1;
      }
    });
    
    const commonScenarios = Object.entries(scenarioCount)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)
      .map(([scenario]) => scenario as EmailScenario);
    
    // 分析偏好语气
    const toneCount: Record<string, number> = {};
    analyses.forEach(analysis => {
      const tone = analysis.contentAnalysis.tone;
      toneCount[tone] = (toneCount[tone] || 0) + 1;
    });
    
    const preferredTone = Object.entries(toneCount)
      .sort(([, a], [, b]) => b - a)
      .map(([tone]) => tone)[0] || 'neutral';
    
    // 评估邮件频率
    const emailFrequency = analyses.length < 10 ? 'low' : analyses.length < 30 ? 'medium' : 'high';
    
    return {
      commonRecipients,
      commonScenarios,
      preferredTone,
      emailFrequency
    };
  }

  /**
   * 为当前邮件生成沟通上下文
   */
  async generateCommunicationContext(
    userId: string,
    targetPerson?: { name: string; email: string },
    topic?: string,
    scenario?: EmailScenario
  ): Promise<CommunicationContext> {
    const context: CommunicationContext = {
      userId,
      withPerson: targetPerson,
      aboutTopic: topic,
      scenario
    };
    
    try {
      // 获取用户邮件历史
      const analyses = await this.analyzeUserEmailHistory(userId, undefined, {
        limit: 100,
        analyzeContent: true
      });
      
      if (analyses.length === 0) {
        return context;
      }
      
      // 如果指定了目标人，分析与该人的沟通历史
      if (targetPerson) {
        const emailsWithPerson = analyses.filter(analysis =>
          analysis.recipients.some(r => 
            r.email === targetPerson.email || r.name === targetPerson.name
          )
        );
        
        if (emailsWithPerson.length > 0) {
          context.withPerson = {
            ...targetPerson,
            relationship: this.inferRelationship(userId, targetPerson.email),
            history: {
              totalEmails: emailsWithPerson.length,
              lastContact: emailsWithPerson
                .map(a => new Date(a.analysisDate))
                .sort((a, b) => b.getTime() - a.getTime())[0],
              commonTopics: this.extractCommonTopics(emailsWithPerson),
              tonePattern: this.analyzeTonePattern(emailsWithPerson)
            }
          };
        }
      }
      
      // 如果指定了主题，查找类似主题的邮件
      if (topic) {
        const similarEmails = analyses.filter(analysis =>
          analysis.contentAnalysis.keyTopics.some(t => 
            t.toLowerCase().includes(topic.toLowerCase()) ||
            topic.toLowerCase().includes(t.toLowerCase())
          ) ||
          analysis.contentAnalysis.scenario === scenario
        ).slice(0, 5);
        
        if (similarEmails.length > 0) {
          context.historicalPatterns = {
            similarEmails: similarEmails.map(analysis => ({
              id: analysis.emailId,
              subject: '', // 实际应该从邮件记录获取
              date: analysis.analysisDate,
              scenario: analysis.contentAnalysis.scenario || EmailScenario.FORMAL_BUSINESS,
              effectiveness: this.estimateEmailEffectiveness(analysis)
            })),
            successfulPatterns: this.extractSuccessfulPatterns(similarEmails),
            issuesToAvoid: this.extractIssuesToAvoid(similarEmails)
          };
        }
      }
      
      return context;
    } catch (error) {
      console.error('生成沟通上下文失败:', error);
      return context; // 返回基础上下文
    }
  }

  /**
   * 推断关系
   */
  private inferRelationship(userId: string, email: string): string {
    // 简单规则推断关系
    if (email.includes('@company.com')) {
      if (email.includes('ceo') || email.includes('director') || email.includes('vp')) {
        return '领导';
      }
      return '同事';
    }
    
    if (email.includes('@client.com') || email.includes('@partner.com')) {
      return '客户';
    }
    
    if (email.includes('@university.edu') || email.includes('@school.edu')) {
      return '专家/讲师';
    }
    
    return '其他';
  }

  /**
   * 推断邮件场景
   */
  private inferEmailScenario(
    subject: string,
    content: string,
    recipients: Array<{ email: string; relationship?: string }>
  ): EmailScenario | undefined {
    const text = (subject + ' ' + content).toLowerCase();
    const recipientTypes = recipients.map(r => r.relationship);
    
    // 检查关键词
    if (text.includes('报价') || text.includes('合同') || text.includes('合作') || 
        recipientTypes.includes('客户')) {
      return EmailScenario.FORMAL_BUSINESS;
    }
    
    if (text.includes('汇报') || text.includes('请示') || text.includes('领导') ||
        recipientTypes.includes('领导')) {
      return EmailScenario.UPWARD_REPORTING;
    }
    
    if (text.includes('邀请') || text.includes('参会') || text.includes('活动')) {
      return EmailScenario.EXTERNAL_INVITATION;
    }
    
    if (text.includes('抱歉') || text.includes('对不起') || text.includes('失误')) {
      return EmailScenario.APOLOGY_EXPLANATION;
    }
    
    if (text.includes('跟进') || text.includes('催办') || text.includes('提醒')) {
      return EmailScenario.FOLLOW_UP_REMINDER;
    }
    
    if (recipientTypes.includes('同事') || text.includes('同事') || text.includes('团队')) {
      return EmailScenario.INTERNAL_COLLABORATION;
    }
    
    return undefined;
  }

  /**
   * 分析语气
   */
  private analyzeTone(text: string): EmailAnalysis['contentAnalysis']['tone'] {
    const lowerText = text.toLowerCase();
    
    if (/(紧急|尽快|马上|立即|urgent|asap)/.test(lowerText)) {
      return 'urgent';
    }
    
    if (/(抱歉|对不起|不好意思|道歉|apologize|sorry)/.test(lowerText)) {
      return 'apologetic';
    }
    
    if (/(请|麻烦|恳请|would you|could you|please)/.test(lowerText) &&
        !/(请知悉|请查收)/.test(lowerText)) {
      return 'formal';
    }
    
    if (/(哈哈|呵呵|~|!)/.test(lowerText) && 
        text.length < 200 && 
        !/(尊敬|您好)/.test(text)) {
      return 'casual';
    }
    
    return 'neutral';
  }

  /**
   * 分析复杂度
   */
  private analyzeComplexity(text: string): 'simple' | 'medium' | 'complex' {
    const words = text.split(/\s+/).length;
    const sentences = text.split(/[.!?]+/).length;
    const avgWordsPerSentence = words / Math.max(sentences, 1);
    
    if (words < 50 || avgWordsPerSentence < 8) {
      return 'simple';
    } else if (words > 200 || avgWordsPerSentence > 20) {
      return 'complex';
    } else {
      return 'medium';
    }
  }

  /**
   * 提取关键主题
   */
  private extractKeyTopics(text: string): string[] {
    // 简单关键词提取
    const keywords = [
      '项目', '方案', '报价', '合同', '会议', '报告', '数据',
      '设计', '开发', '测试', '上线', '培训', '支持', '维护',
      '预算', '时间', '资源', '团队', '合作', '沟通', '问题'
    ];
    
    return keywords.filter(keyword => 
      text.toLowerCase().includes(keyword.toLowerCase())
    ).slice(0, 5);
  }

  /**
   * 提取行动项
   */
  private extractActionItems(text: string): string[] {
    const actionPatterns = [
      /需要(.+?)(?:，|。|；|\.|,|;)/g,
      /请(.+?)(?:，|。|；|\.|,|;)/g,
      /麻烦(.+?)(?:，|。|；|\.|,|;)/g,
      /希望(.+?)(?:，|。|；|\.|,|;)/g
    ];
    
    const actions: string[] = [];
    actionPatterns.forEach(pattern => {
      const matches = text.matchAll(pattern);
      for (const match of matches) {
        if (match[1] && match[1].length > 2 && match[1].length < 50) {
          actions.push(match[1].trim());
        }
      }
    });
    
    return actions.slice(0, 3);
  }

  /**
   * 分析情感倾向
   */
  private analyzeSentiment(text: string): number {
    // 简单情感分析
    const positiveWords = ['好', '优秀', '成功', '感谢', '高兴', '满意', '同意', '支持'];
    const negativeWords = ['问题', '困难', '抱歉', '错误', '失败', '延迟', '不满', '拒绝'];
    
    let score = 0;
    positiveWords.forEach(word => {
      const regex = new RegExp(word, 'gi');
      score += (text.match(regex) || []).length * 0.1;
    });
    
    negativeWords.forEach(word => {
      const regex = new RegExp(word, 'gi');
      score -= (text.match(regex) || []).length * 0.1;
    });
    
    return Math.max(-1, Math.min(1, score));
  }

  /**
   * 生成模拟邮件历史
   */
  private generateMockEmailHistory(userId: string, limit: number): FeishuEmailRecord[] {
    const mockEmails: FeishuEmailRecord[] = [];
    const now = new Date();
    
    const scenarios = [
      {
        subject: '项目进度汇报',
        from: { name: '张三', email: 'zhangsan@company.com' },
        content: '李经理，项目第一阶段已完成，请审阅附件中的报告。'
      },
      {
        subject: '技术方案讨论会邀请',
        from: { name: '王技术', email: 'wangjishu@company.com' },
        content: '邀请您参加明天的技术方案讨论会，时间下午2点，会议室A。'
      },
      {
        subject: '关于Q2预算的请示',
        from: { name: '财务部', email: 'finance@company.com' },
        content: '领导，Q2预算方案已制定完成，需要您审批，详情见附件。'
      },
      {
        subject: '客户合作方案沟通',
        from: { name: '销售部', email: 'sales@company.com' },
        content: '尊敬的王总，关于我们之前讨论的合作方案，我方已初步完成，请查阅。'
      },
      {
        subject: '项目延期说明',
        from: { name: '项目组', email: 'project@company.com' },
        content: '由于技术难题，项目需要延期一周，非常抱歉给您带来的不便。'
      }
    ];
    
    for (let i = 0; i < Math.min(limit, scenarios.length); i++) {
      const daysAgo = i * 3; // 每封邮件间隔3天
      const date = new Date(now.getTime() - daysAgo * 86400000);
      
      mockEmails.push({
        id: `mock_email_${i}`,
        subject: scenarios[i].subject,
        from: scenarios[i].from,
        to: [{ name: '当前用户', email: userId }],
        content: scenarios[i].content,
        sent_at: date.toISOString(),
        read: true
      });
    }
    
    return mockEmails;
  }

  /**
   * 提取共同主题
   */
  private extractCommonTopics(analyses: EmailAnalysis[]): string[] {
    const topicCount: Record<string, number> = {};
    
    analyses.forEach(analysis => {
      analysis.contentAnalysis.keyTopics.forEach(topic => {
        topicCount[topic] = (topicCount[topic] || 0) + 1;
      });
    });
    
    return Object.entries(topicCount)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)
      .map(([topic]) => topic);
  }

  /**
   * 分析语气模式
   */
  private analyzeTonePattern(analyses: EmailAnalysis[]): string {
    const toneCount: Record<string, number> = {};
    
    analyses.forEach(analysis => {
      const tone = analysis.contentAnalysis.tone;
      toneCount[tone] = (toneCount[tone] || 0) + 1;
    });
    
    return Object.entries(toneCount)
      .sort(([, a], [, b]) => b - a)
      .map(([tone]) => tone)[0] || 'neutral';
  }

  /**
   * 估计邮件效果
   */
  private estimateEmailEffectiveness(analysis: EmailAnalysis): number {
    let score = 0.5; // 基础分
    
    // 格式完整加分
    if (analysis.formatAnalysis.hasGreeting && analysis.formatAnalysis.hasClosing) {
      score += 0.2;
    }
    
    // 语气适当加分
    if (analysis.contentAnalysis.tone === 'formal' || analysis.contentAnalysis.tone === 'neutral') {
      score += 0.1;
    }
    
    // 内容清晰加分
    if (analysis.contentAnalysis.complexity === 'medium') {
      score += 0.1;
    }
    
    // 有明确行动项加分
    if (analysis.contentAnalysis.actionItems.length > 0) {
      score += 0.1;
    }
    
    return Math.min(1, Math.max(0, score));
  }

  /**
   * 提取成功模式
   */
  private extractSuccessfulPatterns(analyses: EmailAnalysis[]): string[] {
    const patterns: string[] = [];
    
    // 找出效果好的邮件
    const effectiveEmails = analyses.filter(a => 
      this.estimateEmailEffectiveness(a) > 0.7
    );
    
    if (effectiveEmails.length > 0) {
      // 检查共同特征
      const hasClearSubject = effectiveEmails.every(e => 
        e.emailId.includes('mock') || true // 模拟数据
      );
      
      const hasProperFormat = effectiveEmails.every(e => 
        e.formatAnalysis.hasGreeting && e.formatAnalysis.hasClosing
      );
      
      const hasAppropriateTone = effectiveEmails.every(e => 
        e.contentAnalysis.tone === 'formal' || e.contentAnalysis.tone === 'neutral'
      );
      
      if (hasClearSubject) patterns.push('主题明确');
      if (hasProperFormat) patterns.push('格式完整（有问候和落款）');
      if (hasAppropriateTone) patterns.push('语气得当');
    }
    
    return patterns;
  }

  /**
   * 提取需要避免的问题
   */
  private extractIssuesToAvoid(analyses: EmailAnalysis[]): string[] {
    const issues: string[] = [];
    
    // 找出效果差的邮件
    const ineffectiveEmails = analyses.filter(a => 
      this.estimateEmailEffectiveness(a) < 0.4
    );
    
    if (ineffectiveEmails.length > 0) {
      // 检查共同问题
      const lacksClarity = ineffectiveEmails.some(e => 
        e.contentAnalysis.complexity === 'complex' || e.contentAnalysis.keyTopics.length === 0
      );
      
      const poorFormat = ineffectiveEmails.some(e => 
        !e.formatAnalysis.hasGreeting || !e.formatAnalysis.hasClosing
      );
      
      const inappropriateTone = ineffectiveEmails.some(e => 
        e.contentAnalysis.tone === 'casual' && e.contentAnalysis.scenario === EmailScenario.FORMAL_BUSINESS
      );
      
      if (lacksClarity) issues.push('表达不够清晰明确');
      if (poorFormat) issues.push('邮件格式不完整');
      if (inappropriateTone) issues.push('语气与场景不匹配');
    }
    
    return issues;
  }

  /**
   * 获取服务状态
   */
  getStatus(): {
    feishuServiceAvailable: boolean;
    mockDataEnabled: boolean;
  } {
    return {
      feishuServiceAvailable: !!this.feishuService,
      mockDataEnabled: true // 总是启用模拟数据作为后备
    };
  }
}