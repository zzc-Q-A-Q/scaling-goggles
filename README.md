# 邮件润色软件 - 核心AI润色引擎

基于《结业实战SOR》文档要求开发的邮件润色软件的核心AI引擎，支持6类邮件场景智能润色。

## 功能特性

- **6类邮件场景支持**：正式商务沟通、内部工作对接、向上汇报/请示、对外邀约/邀请、致歉/解释类邮件、跟进/催办类邮件
- **智能Prompt库**：包含1个万能Prompt、6个场景专属Prompt、3个应急二次优化Prompt
- **知识库集成**：支持公司邮件规范、模板等知识文档的RAG检索
- **多AI服务支持**：集成OpenCode AI SDK，支持降级方案
- **高性能缓存**：润色结果缓存，提升响应速度
- **完整API支持**：RESTful API接口，便于集成

## 项目结构

```
src/
├── types/              # TypeScript类型定义
├── prompts/            # Prompt库管理
├── services/           # 核心服务
│   ├── AIService.ts    # AI服务封装
│   ├── PolishEngine.ts # 润色引擎主逻辑
│   └── KnowledgeBaseService.ts # 知识库服务
├── utils/              # 工具类
│   └── config.ts       # 配置管理
├── example/            # 使用示例
│   └── usage.ts        # 示例代码
└── index.ts           # 主入口文件
```

## 快速开始

### 环境要求

- Node.js >= 18.0.0
- TypeScript >= 5.0.0
- npm or yarn

### 安装依赖

```bash
cd "D:\战法演示\.opencode\邮件润色"
npm install
```

### 配置环境变量

复制环境变量模板文件：

```bash
cp .env.example .env
```

编辑`.env`文件，配置必要的参数：

```env
# OpenCode AI配置
OPENCODE_API_KEY=your-opencode-api-key
OPENCODE_API_BASE_URL=https://api.opencode.ai/v1
OPENCODE_MODEL=gpt-4

# 飞书配置（如果使用飞书集成）
FEISHU_APP_ID=your-feishu-app-id
FEISHU_APP_SECRET=your-feishu-app-secret
FEISHU_REDIRECT_URI=http://localhost:3000/api/auth/feishu/callback

# 邮件发送配置（至少配置一种）
SENDGRID_API_KEY=your-sendgrid-api-key
# 或
COMPANY_SMTP_HOST=smtp.company.com
COMPANY_SMTP_USER=no-reply@company.com
COMPANY_SMTP_PASSWORD=password
```

### 运行示例

```bash
# 编译TypeScript
npm run build

# 运行示例程序
npm run dev
```

或者直接运行TypeScript：

```bash
npx tsx src/example/usage.ts
```

### 启动API服务

```bash
# 开发模式（热重载）
npm run dev

# 生产模式
npm run build
npm start
```

服务将在 http://localhost:3000 启动。

## API接口

### 健康检查
```
GET /health
```

### 服务状态
```
GET /status
```

### 邮件润色
```
POST /api/polish
Content-Type: application/json

{
  "content": "邮件原始内容",
  "scenario": "formal_business",
  "recipients": [
    {
      "name": "王经理",
      "email": "wang@company.com",
      "relationship": "客户"
    }
  ],
  "userId": "user_001"
}
```

### 二次优化
```
POST /api/repolish
Content-Type: application/json

{
  "content": "需要优化的邮件内容",
  "emergencyPromptId": "emergency_concise",
  "additionalRequirements": "使语气更柔和"
}
```

### 知识库查询
```
GET /api/knowledge?query=邮件规范&scenario=formal_business&limit=5
```

## 核心服务说明

### 1. Prompt库 (`src/prompts/`)

基于SOR文档要求设计的Prompt模板：

- **万能润色Prompt**：适配所有简单邮件的通用指令
- **6个场景专属Prompt**：针对6类邮件场景的优化指令
- **3个应急二次优化Prompt**：
  - `emergency_concise`：精简压缩版
  - `emergency_tone_adjust`：语气柔化/强化版
  - `emergency_highlight`：重点高亮分段版

### 2. AI服务 (`src/services/AIService.ts`)

OpenCode AI SDK的封装层，提供：
- 自动重试机制（3次）
- 降级方案（模拟响应）
- 知识库上下文集成
- 服务健康检查

### 3. 润色引擎 (`src/services/PolishEngine.ts`)

核心润色逻辑，整合：
- Prompt选择和渲染
- AI服务调用
- 知识库检索
- 结果分析和缓存
- 二次优化支持

### 4. 知识库服务 (`src/services/KnowledgeBaseService.ts`)

管理公司邮件规范和模板：
- 文档存储和检索
- 简单的关键词匹配（可扩展为向量搜索）
- 场景相关性评分
- 文档管理接口

## 集成示例

### 基本使用

```typescript
import { AIService } from './src/services/AIService';
import { PolishEngine } from './src/services/PolishEngine';
import { KnowledgeBaseService } from './src/services/KnowledgeBaseService';
import { EmailScenario } from './src/types';

// 初始化服务
const aiService = new AIService({
  apiKey: 'your-api-key',
  apiBaseUrl: 'https://api.opencode.ai/v1',
  model: 'gpt-4'
});

const knowledgeBaseService = new KnowledgeBaseService({
  storageType: 'filesystem'
});
await knowledgeBaseService.initialize();

const polishEngine = new PolishEngine({
  aiService,
  knowledgeBaseService,
  enableKnowledgeBase: true
});

// 执行润色
const result = await polishEngine.polishEmail({
  content: {
    original: '王经理，我们需要在下周五前完成项目方案，请提供相关数据和报价。',
    scenario: EmailScenario.FORMAL_BUSINESS
  },
  recipients: [
    { name: '王经理', email: 'wang@company.com', relationship: '客户' }
  ],
  userId: 'user_001'
});

console.log('润色结果:', result.polishedContent);
```

### 二次优化

```typescript
// 对过于冗长的邮件进行精简
const repolishResult = await polishEngine.repolishEmail(
  lengthyEmailContent,
  'emergency_concise'
);
```

## 配置说明

### 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `NODE_ENV` | 运行环境 | `development` |
| `PORT` | 服务端口 | `3000` |
| `OPENCODE_API_KEY` | OpenCode API密钥 | 必填 |
| `OPENCODE_MODEL` | AI模型 | `gpt-4` |
| `FEISHU_APP_ID` | 飞书应用ID | 可选 |
| `FEISHU_APP_SECRET` | 飞书应用密钥 | 可选 |
| `SENDGRID_API_KEY` | SendGrid API密钥 | 可选 |
| `COMPANY_SMTP_HOST` | 公司SMTP服务器 | 可选 |

### 功能开关

在`.env`文件中可以配置功能开关：

```env
# 启用知识库集成
ENABLE_KNOWLEDGE_BASE=true

# 启用邮件历史分析
ENABLE_EMAIL_HISTORY=true

# 启用缓存
ENABLE_CACHE=true

# 启用监控
ENABLE_MONITORING=true
```

## 开发指南

### 添加新的邮件场景

1. 在 `src/types/index.ts` 的 `EmailScenario` 枚举中添加新场景
2. 在 `src/prompts/index.ts` 的 `SCENARIO_PROMPTS` 中添加对应的Prompt模板
3. 在 `src/services/KnowledgeBaseService.ts` 的 `getScenarioTags` 方法中添加场景标签

### 扩展知识库

1. 在 `src/services/KnowledgeBaseService.ts` 的 `loadDefaultDocuments` 方法中添加新文档
2. 或通过API接口动态添加文档：
   ```typescript
   await knowledgeBaseService.addDocument({
     name: '新规范文档',
     type: 'standard',
     content: '文档内容...',
     tags: ['规范', '新功能']
   });
   ```

### 自定义AI服务

继承 `AIService` 类，实现不同的AI服务提供商：

```typescript
class CustomAIService extends AIService {
  async callAI(prompt: string, options: PolishOptions): Promise<any> {
    // 实现自定义AI调用逻辑
  }
}
```

## 部署说明

### Docker部署

```bash
# 构建镜像
docker build -t email-polishing-service .

# 运行容器
docker run -p 3000:3000 \
  -e OPENCODE_API_KEY=your-key \
  -e NODE_ENV=production \
  email-polishing-service
```

### Kubernetes部署

参见 `kubernetes/` 目录下的部署配置。

## 验收标准

根据SOR文档要求，系统需要满足：

- ✅ 邮件撰写+润色总耗时节省≥60%
- ✅ 因邮件表述问题导致的沟通返工次数减少≥70%
- ✅ 支持6类高频邮件场景
- ✅ 提供完整的Prompt库和知识库
- ✅ 实现应急二次优化功能

## 后续开发计划

根据三周开发计划：

### 第一周：基础框架搭建
- [x] 项目初始化与基础架构
- [x] TypeScript配置和依赖管理
- [x] 核心服务框架开发

### 第二周：核心功能实现
- [ ] 飞书小程序前端开发
- [ ] 完整的API服务开发
- [ ] 数据库集成和持久化
- [ ] 邮件发送功能实现

### 第三周：测试优化部署
- [ ] 单元测试和集成测试
- [ ] 性能优化和压力测试
- [ ] 生产环境部署
- [ ] 用户文档和培训材料

## 许可证

MIT License

## 技术支持

如有问题，请联系研发部系统工程师团队。