/**
 * 邮件润色服务主入口
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { config, configErrors } from '@/utils/config';
import { AIService } from '@/services/AIService';
import { PolishEngine } from '@/services/PolishEngine';
import { KnowledgeBaseService } from '@/services/KnowledgeBaseService';

// 导入控制器
import { AuthController } from '@/controllers/AuthController';
import { userController } from '@/controllers/UserController';
import { scenarioController } from '@/controllers/ScenarioController';
import { emailController } from '@/controllers/EmailController';

// 导入中间件
import { authenticate, requirePermission } from '@/middleware/auth';

// 创建Express应用
const app = express();

// 中间件
app.use(helmet()); // 安全头部
app.use(cors()); // CORS
app.use(compression()); // 压缩
app.use(express.json({ limit: '10mb' })); // JSON解析
app.use(express.urlencoded({ extended: true })); // URL编码解析

// 请求日志中间件
app.use((req, res, next) => {
  const start = Date.now();
  const { method, originalUrl, ip } = req;
  
  // 记录请求开始
  console.log(`[${new Date().toISOString()}] ${method} ${originalUrl} - ${ip}`);
  
  // 监听响应完成
  res.on('finish', () => {
    const duration = Date.now() - start;
    const { statusCode } = res;
    const logLevel = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';
    const logMessage = `[${new Date().toISOString()}] ${method} ${originalUrl} ${statusCode} ${duration}ms - ${ip}`;
    
    console[logLevel](logMessage);
  });
  
  next();
});

// 初始化控制器（仅AuthController需要实例化）
const authController = new AuthController();

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'email-polishing-service',
    version: '1.0.0'
  });
});

// 服务状态端点
app.get('/status', async (req, res) => {
  try {
    // 这里可以添加各服务的状态检查
    const serviceStatus = {
      api: 'running',
      configErrors,
      environment: config.nodeEnv,
      timestamp: new Date().toISOString()
    };
    
    res.json(serviceStatus);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to get service status',
      details: error.message
    });
  }
});

// ==================== 认证路由 ====================
app.get('/api/auth/feishu/url', (req, res) => authController.getOAuthUrl(req, res));
app.get('/api/auth/feishu/callback', (req, res) => authController.handleOAuthCallback(req, res));
app.get('/api/auth/current', authenticate, (req, res) => authController.getCurrentUser(req, res));
app.post('/api/auth/refresh', (req, res) => authController.refreshToken(req, res));
app.post('/api/auth/logout', authenticate, (req, res) => authController.logout(req, res));
app.get('/api/auth/status', (req, res) => authController.getServiceStatus(req, res));

// ==================== 用户管理路由 ====================
app.get('/api/users/me', authenticate, (req, res) => userController.getCurrentUser(req, res));
app.get('/api/users/:id', authenticate, (req, res) => userController.getUserById(req, res));
app.put('/api/users/:id', authenticate, (req, res) => userController.updateUser(req, res));
app.put('/api/users/:id/permissions', authenticate, (req, res) => userController.updateUserPermissions(req, res));
app.get('/api/users/search', authenticate, (req, res) => userController.searchUsers(req, res));
app.get('/api/users/:id/stats', authenticate, (req, res) => userController.getUserStats(req, res));
app.get('/api/users/system/stats', authenticate, (req, res) => userController.getSystemUserStats(req, res));
app.get('/api/users/:id/export', authenticate, (req, res) => userController.exportUserData(req, res));
app.delete('/api/users/:id/deactivate', authenticate, (req, res) => userController.deactivateUser(req, res));
app.get('/api/users/feishu/status', authenticate, (req, res) => userController.getFeishuServiceStatus(req, res));

// ==================== 邮件场景路由 ====================
app.get('/api/scenarios', (req, res) => scenarioController.getAllScenarios(req, res));
app.get('/api/scenarios/:scenarioType', (req, res) => scenarioController.getScenarioByType(req, res));
app.get('/api/scenarios/emergency/:promptId?', (req, res) => scenarioController.getEmergencyPrompt(req, res));
app.put('/api/scenarios/:scenarioId/prompt', authenticate, (req, res) => scenarioController.updateScenarioPrompt(req, res));
app.post('/api/scenarios/initialize', authenticate, (req, res) => scenarioController.initializeDefaultScenarios(req, res));
app.get('/api/scenarios/search', (req, res) => scenarioController.searchScenarios(req, res));
app.get('/api/scenarios/stats', authenticate, (req, res) => scenarioController.getScenarioStats(req, res));
app.get('/api/scenarios/top', (req, res) => scenarioController.getTopScenarios(req, res));
app.put('/api/scenarios/batch', authenticate, (req, res) => scenarioController.batchUpdateScenarios(req, res));
app.get('/api/scenarios/type-map', (req, res) => scenarioController.getScenarioTypeMap(req, res));
app.get('/api/scenarios/greetings', (req, res) => scenarioController.getScenarioGreetings(req, res));
app.get('/api/scenarios/service-status', (req, res) => scenarioController.getServiceStatus(req, res));

// ==================== 邮件润色路由 ====================
app.post('/api/emails/polish', authenticate, (req, res) => emailController.polishEmail(req, res));
app.post('/api/emails/repolish', authenticate, (req, res) => emailController.repolishEmail(req, res));
app.post('/api/emails/records', authenticate, (req, res) => emailController.createEmailRecord(req, res));
app.post('/api/emails/send', authenticate, (req, res) => emailController.sendEmail(req, res));
app.post('/api/emails/:recordId/retry', authenticate, (req, res) => emailController.retryFailedEmail(req, res));
app.get('/api/emails/records/:recordId', authenticate, (req, res) => emailController.getEmailRecord(req, res));
app.get('/api/emails/records', authenticate, (req, res) => emailController.getUserEmailRecords(req, res));
app.get('/api/emails/:userId/stats', authenticate, (req, res) => emailController.getUserEmailStats(req, res));
app.get('/api/emails/system/stats', authenticate, (req, res) => emailController.getSystemEmailStats(req, res));
app.get('/api/emails/search', authenticate, (req, res) => emailController.searchEmailRecords(req, res));
app.get('/api/emails/knowledge', (req, res) => emailController.queryKnowledgeBase(req, res));
app.get('/api/emails/service-status', authenticate, (req, res) => emailController.getEmailServiceStatus(req, res));

// ==================== 旧版API兼容性端点 ====================
// 示例API端点
app.post('/api/polish', async (req, res) => {
  try {
    const { content, scenario, recipients, userId } = req.body;
    
    if (!content || !scenario) {
      return res.status(400).json({
        error: 'Missing required fields: content and scenario are required'
      });
    }
    
    // 这里应该初始化服务（实际项目中应该复用单例）
    const aiService = new AIService(config.opencode);
    const knowledgeBaseService = new KnowledgeBaseService({
      storageType: 'filesystem'
    });
    await knowledgeBaseService.initialize();
    
    const polishEngine = new PolishEngine({
      aiService,
      knowledgeBaseService,
      enableKnowledgeBase: config.features.enableKnowledgeBase
    });
    
    const polishRequest = {
      content: {
        original: content,
        scenario
      },
      recipients: recipients || [],
      userId: userId || 'anonymous',
      useKnowledgeBase: config.features.enableKnowledgeBase
    };
    
    const result = await polishEngine.polishEmail(polishRequest);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Polish API error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 二次优化端点
app.post('/api/repolish', async (req, res) => {
  try {
    const { content, emergencyPromptId, additionalRequirements } = req.body;
    
    if (!content || !emergencyPromptId) {
      return res.status(400).json({
        error: 'Missing required fields: content and emergencyPromptId are required'
      });
    }
    
    const aiService = new AIService(config.opencode);
    const polishEngine = new PolishEngine({ aiService });
    
    const result = await polishEngine.repolishEmail(
      content,
      emergencyPromptId,
      additionalRequirements
    );
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Repolish API error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 知识库端点
app.get('/api/knowledge', async (req, res) => {
  try {
    const { query, scenario, limit } = req.query;
    
    const knowledgeBaseService = new KnowledgeBaseService({
      storageType: 'filesystem'
    });
    await knowledgeBaseService.initialize();
    
    const documents = await knowledgeBaseService.getRelevantDocuments(
      query as string || '',
      scenario as any,
      parseInt(limit as string) || 5
    );
    
    res.json({
      success: true,
      data: documents
    });
  } catch (error) {
    console.error('Knowledge API error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// 404处理
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    path: req.originalUrl,
    method: req.method
  });
});

// 错误处理中间件
app.use((error: any, req: any, res: any, next: any) => {
  console.error('Unhandled error:', error);
  res.status(500).json({
    error: 'Internal server error',
    message: error.message,
    stack: config.nodeEnv === 'development' ? error.stack : undefined
  });
});

// 启动服务器
const PORT = config.port;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════════╗
║          邮件润色服务已启动                                 ║
╠══════════════════════════════════════════════════════════╣
║ 服务名称: 邮件润色AI助手                                   ║
║ 运行环境: ${config.nodeEnv.padEnd(30)} ║
║ 服务端口: ${PORT.toString().padEnd(30)} ║
║ API前缀: ${config.apiPrefix.padEnd(30)} ║
║ 健康检查: http://localhost:${PORT}/health                ║
║ 服务状态: http://localhost:${PORT}/status                ║
║                                                          ║
║ 核心功能:                                               ║
║  • 6类邮件场景润色                                        ║
║  • AI智能优化                                            ║
║  • 知识库集成                                            ║
║  • 应急二次优化                                          ║
╚══════════════════════════════════════════════════════════╝
    `);
    
    if (configErrors.length > 0) {
      console.warn('\n⚠️  配置警告:');
      configErrors.forEach(error => console.warn(`   • ${error}`));
    }
  });
}

export default app;