/**
 * 知识库服务
 * 管理公司邮件规范、模板等知识文档，支持RAG检索
 */

import { KnowledgeDocument, EmailScenario } from '@/types';

export interface KnowledgeBaseConfig {
  storageType: 'minio' | 'database' | 'filesystem';
  minioConfig?: {
    endpoint: string;
    port: number;
    accessKey: string;
    secretKey: string;
    bucket: string;
  };
  enableVectorSearch?: boolean;
  vectorDimension?: number;
  similarityThreshold?: number;
}

export class KnowledgeBaseService {
  private config: KnowledgeBaseConfig;
  private documents: KnowledgeDocument[] = [];
  private initialized = false;

  constructor(config: KnowledgeBaseConfig) {
    this.config = {
      enableVectorSearch: false,
      vectorDimension: 384,
      similarityThreshold: 0.7,
      ...config
    };
  }

  /**
   * 初始化知识库
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    console.log('初始化知识库服务...');
    
    try {
      // 1. 加载默认知识文档（公司邮件规范等）
      await this.loadDefaultDocuments();
      
      // 2. 初始化向量搜索（如果启用）
      if (this.config.enableVectorSearch) {
        await this.initializeVectorSearch();
      }
      
      this.initialized = true;
      console.log(`知识库初始化完成，加载了 ${this.documents.length} 个文档`);
    } catch (error) {
      console.error('知识库初始化失败:', error);
      throw error;
    }
  }

  /**
   * 加载默认知识文档
   */
  private async loadDefaultDocuments(): Promise<void> {
    // 默认的公司邮件规范文档
    const defaultDocs: KnowledgeDocument[] = [
      {
        id: 'standard_001',
        name: '公司邮件沟通礼仪规范',
        type: 'standard',
        content: `公司邮件沟通礼仪规范：
1. 称谓规范：
   - 对客户：使用"尊敬的王经理/李总"等正式称谓
   - 对领导：使用"尊敬的张总/王总监"
   - 对同事：使用"张三/李四"或"张三经理"
   
2. 格式要求：
   - 必须有明确的主题行
   - 开头必须有问候语
   - 正文分段清晰，每段一个主题
   - 结尾必须有落款和联系方式
   
3. 语言要求：
   - 使用标准普通话书面语
   - 避免网络用语和口语化表达
   - 专业术语使用准确
   - 语气礼貌得体
   
4. 附件要求：
   - 附件必须有明确的文件名
   - 在正文中说明附件内容
   - 单个附件不超过10MB
   - 敏感文件必须加密`,
        tags: ['规范', '礼仪', '格式']
      },
      {
        id: 'template_001',
        name: '商务沟通邮件模板',
        type: 'template',
        content: `商务沟通邮件模板：

[邮件主题：关于[事项]的沟通]

尊敬的[对方姓名/职位]：

您好！

[正文内容，说明沟通事项]

[具体请求或建议]

期待您的回复！

此致
敬礼！

[您的姓名]
[您的职位]
[公司名称]
[联系电话]
[日期]`,
        tags: ['模板', '商务', '正式']
      },
      {
        id: 'standard_002',
        name: '内部工作邮件简化规范',
        type: 'standard',
        content: `内部工作邮件简化规范：
1. 可以省略正式称谓，直接使用名字
2. 主题行简明扼要，说明核心事项
3. 正文直接说明需求，减少客套话
4. 使用项目符号列举要点
5. 明确时间节点和责任人
6. 可以省略标准落款，使用部门签名`,
        tags: ['内部', '简化', '规范']
      }
    ];
    
    this.documents.push(...defaultDocs);
  }

  /**
   * 初始化向量搜索
   */
  private async initializeVectorSearch(): Promise<void> {
    console.log('初始化向量搜索（模拟）...');
    // 实际项目中需要集成向量数据库如Pinecone、Weaviate等
    // 这里使用简单模拟
  }

  /**
   * 获取相关文档
   */
  async getRelevantDocuments(
    query: string,
    scenario?: EmailScenario,
    limit: number = 5
  ): Promise<KnowledgeDocument[]> {
    await this.ensureInitialized();
    
    // 简单的关键词匹配（实际项目应使用向量搜索）
    const queryLower = query.toLowerCase();
    const scenarioTags = this.getScenarioTags(scenario);
    
    const relevantDocs = this.documents.filter(doc => {
      // 检查文档标签是否匹配场景
      const hasScenarioTag = scenarioTags.some(tag => doc.tags.includes(tag));
      
      // 检查内容是否包含查询关键词
      const hasKeyword = doc.content.toLowerCase().includes(queryLower) ||
                        doc.name.toLowerCase().includes(queryLower);
      
      // 检查标签是否匹配
      const hasTagMatch = doc.tags.some(tag => queryLower.includes(tag));
      
      return hasScenarioTag || hasKeyword || hasTagMatch;
    });
    
    // 简单的相关性评分
    const scoredDocs = relevantDocs.map(doc => {
      let score = 0;
      
      // 场景匹配加分
      if (scenarioTags.some(tag => doc.tags.includes(tag))) {
        score += 0.5;
      }
      
      // 关键词匹配加分
      const keywordMatches = this.countKeywordMatches(doc.content, query);
      score += keywordMatches * 0.1;
      
      // 文档类型权重
      if (doc.type === 'standard') {
        score += 0.3; // 规范文档权重更高
      }
      
      return {
        ...doc,
        relevanceScore: Math.min(1, score) // 确保不超过1
      };
    });
    
    // 按相关性排序并限制数量
    return scoredDocs
      .sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0))
      .slice(0, limit);
  }

  /**
   * 根据场景获取相关标签
   */
  private getScenarioTags(scenario?: EmailScenario): string[] {
    const tags: string[] = [];
    
    if (!scenario) {
      return tags;
    }
    
    switch (scenario) {
      case EmailScenario.FORMAL_BUSINESS:
        tags.push('商务', '正式', '客户');
        break;
      case EmailScenario.INTERNAL_COLLABORATION:
        tags.push('内部', '简化', '工作');
        break;
      case EmailScenario.UPWARD_REPORTING:
        tags.push('汇报', '领导', '正式');
        break;
      case EmailScenario.EXTERNAL_INVITATION:
        tags.push('邀请', '正式', '活动');
        break;
      case EmailScenario.APOLOGY_EXPLANATION:
        tags.push('致歉', '解释', '正式');
        break;
      case EmailScenario.FOLLOW_UP_REMINDER:
        tags.push('跟进', '催办', '工作');
        break;
    }
    
    return tags;
  }

  /**
   * 统计关键词匹配次数
   */
  private countKeywordMatches(content: string, query: string): number {
    const contentLower = content.toLowerCase();
    const queryWords = query.toLowerCase().split(/\s+/).filter(word => word.length > 2);
    
    let matches = 0;
    for (const word of queryWords) {
      const regex = new RegExp(`\\b${word}\\b`, 'gi');
      const wordMatches = (contentLower.match(regex) || []).length;
      matches += wordMatches;
    }
    
    return matches;
  }

  /**
   * 添加文档到知识库
   */
  async addDocument(doc: Omit<KnowledgeDocument, 'id'>): Promise<KnowledgeDocument> {
    await this.ensureInitialized();
    
    const newDoc: KnowledgeDocument = {
      ...doc,
      id: `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };
    
    this.documents.push(newDoc);
    console.log(`文档添加到知识库: ${newDoc.name} (ID: ${newDoc.id})`);
    
    return newDoc;
  }

  /**
   * 删除文档
   */
  async deleteDocument(id: string): Promise<boolean> {
    await this.ensureInitialized();
    
    const initialLength = this.documents.length;
    this.documents = this.documents.filter(doc => doc.id !== id);
    
    const deleted = this.documents.length < initialLength;
    if (deleted) {
      console.log(`文档已删除: ${id}`);
    }
    
    return deleted;
  }

  /**
   * 搜索文档
   */
  async searchDocuments(
    keyword: string,
    docType?: string,
    tags?: string[]
  ): Promise<KnowledgeDocument[]> {
    await this.ensureInitialized();
    
    return this.documents.filter(doc => {
      // 类型过滤
      if (docType && doc.type !== docType) {
        return false;
      }
      
      // 标签过滤
      if (tags && tags.length > 0) {
        const hasTag = tags.some(tag => doc.tags.includes(tag));
        if (!hasTag) {
          return false;
        }
      }
      
      // 关键词搜索
      const keywordLower = keyword.toLowerCase();
      return doc.name.toLowerCase().includes(keywordLower) ||
             doc.content.toLowerCase().includes(keywordLower) ||
             doc.tags.some(tag => tag.toLowerCase().includes(keywordLower));
    });
  }

  /**
   * 获取所有文档
   */
  async getAllDocuments(): Promise<KnowledgeDocument[]> {
    await this.ensureInitialized();
    return [...this.documents];
  }

  /**
   * 获取知识库统计信息
   */
  async getStats(): Promise<{
    totalDocuments: number;
    byType: Record<string, number>;
    byTag: Record<string, number>;
  }> {
    await this.ensureInitialized();
    
    const byType: Record<string, number> = {};
    const byTag: Record<string, number> = {};
    
    for (const doc of this.documents) {
      // 统计类型
      byType[doc.type] = (byType[doc.type] || 0) + 1;
      
      // 统计标签
      for (const tag of doc.tags) {
        byTag[tag] = (byTag[tag] || 0) + 1;
      }
    }
    
    return {
      totalDocuments: this.documents.length,
      byType,
      byTag
    };
  }

  /**
   * 确保知识库已初始化
   */
  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.initialize();
    }
  }

  /**
   * 获取服务状态
   */
  getStatus(): {
    initialized: boolean;
    totalDocuments: number;
    vectorSearchEnabled: boolean;
    storageType: string;
  } {
    return {
      initialized: this.initialized,
      totalDocuments: this.documents.length,
      vectorSearchEnabled: this.config.enableVectorSearch || false,
      storageType: this.config.storageType
    };
  }
}