/**
 * 配置管理工具
 */

import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export interface AppConfig {
  // 服务配置
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  
  // 数据库配置
  db: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
  };
  
  // Redis配置
  redis: {
    host: string;
    port: number;
    password?: string;
  };
  
  // JWT配置
  jwt: {
    secret: string;
    expiresIn: string;
  };
  
  // 飞书配置
  feishu: {
    appId: string;
    appSecret: string;
    redirectUri: string;
  };
  
  // OpenCode AI配置
  opencode: {
    apiKey: string;
    apiBaseUrl: string;
    model: string;
  };
  
  // 邮件发送配置
  email: {
    companySmtp: {
      host: string;
      port: number;
      user: string;
      password: string;
      secure: boolean;
    };
    sendgrid: {
      apiKey: string;
      fromEmail: string;
      fromName: string;
    };
  };
  
  // 对象存储配置
  minio: {
    endpoint: string;
    port: number;
    accessKey: string;
    secretKey: string;
    bucket: string;
  };
  
  // 日志配置
  log: {
    level: string;
    file?: string;
  };
  
  // 功能开关
  features: {
    enableKnowledgeBase: boolean;
    enableEmailHistory: boolean;
    enableCache: boolean;
    enableMonitoring: boolean;
  };
}

/**
 * 加载应用配置
 */
export function loadConfig(): AppConfig {
  const config: AppConfig = {
    // 服务配置
    nodeEnv: getEnv('NODE_ENV', 'development'),
    port: parseInt(getEnv('PORT', '3000')),
    apiPrefix: getEnv('API_PREFIX', '/api/v1'),
    
    // 数据库配置
    db: {
      host: getEnv('DB_HOST', 'localhost'),
      port: parseInt(getEnv('DB_PORT', '3306')),
      name: getEnv('DB_NAME', 'email_polishing'),
      user: getEnv('DB_USER', 'root'),
      password: getEnv('DB_PASSWORD', 'password')
    },
    
    // Redis配置
    redis: {
      host: getEnv('REDIS_HOST', 'localhost'),
      port: parseInt(getEnv('REDIS_PORT', '6379')),
      password: getEnv('REDIS_PASSWORD', '')
    },
    
    // JWT配置
    jwt: {
      secret: getEnv('JWT_SECRET', 'your-jwt-secret-key-change-in-production'),
      expiresIn: getEnv('JWT_EXPIRES_IN', '7d')
    },
    
    // 飞书配置
    feishu: {
      appId: getEnv('FEISHU_APP_ID', ''),
      appSecret: getEnv('FEISHU_APP_SECRET', ''),
      redirectUri: getEnv('FEISHU_REDIRECT_URI', 'http://localhost:3000/api/auth/feishu/callback')
    },
    
    // OpenCode AI配置
    opencode: {
      apiKey: getEnv('OPENCODE_API_KEY', ''),
      apiBaseUrl: getEnv('OPENCODE_API_BASE_URL', 'https://api.opencode.ai/v1'),
      model: getEnv('OPENCODE_MODEL', 'gpt-4')
    },
    
    // 邮件发送配置
    email: {
      companySmtp: {
        host: getEnv('COMPANY_SMTP_HOST', 'smtp.company.com'),
        port: parseInt(getEnv('COMPANY_SMTP_PORT', '587')),
        user: getEnv('COMPANY_SMTP_USER', 'no-reply@company.com'),
        password: getEnv('COMPANY_SMTP_PASSWORD', 'password'),
        secure: getEnv('COMPANY_SMTP_SECURE', 'true') === 'true'
      },
      sendgrid: {
        apiKey: getEnv('SENDGRID_API_KEY', ''),
        fromEmail: getEnv('SENDGRID_FROM_EMAIL', 'no-reply@company.com'),
        fromName: getEnv('SENDGRID_FROM_NAME', '邮件润色助手')
      }
    },
    
    // 对象存储配置
    minio: {
      endpoint: getEnv('MINIO_ENDPOINT', 'localhost'),
      port: parseInt(getEnv('MINIO_PORT', '9000')),
      accessKey: getEnv('MINIO_ACCESS_KEY', 'minioadmin'),
      secretKey: getEnv('MINIO_SECRET_KEY', 'minioadmin'),
      bucket: getEnv('MINIO_BUCKET', 'email-knowledge')
    },
    
    // 日志配置
    log: {
      level: getEnv('LOG_LEVEL', 'info'),
      file: getEnv('LOG_FILE', 'logs/app.log')
    },
    
    // 功能开关
    features: {
      enableKnowledgeBase: getEnv('ENABLE_KNOWLEDGE_BASE', 'true') === 'true',
      enableEmailHistory: getEnv('ENABLE_EMAIL_HISTORY', 'true') === 'true',
      enableCache: getEnv('ENABLE_CACHE', 'true') === 'true',
      enableMonitoring: getEnv('ENABLE_MONITORING', 'true') === 'true'
    }
  };
  
  return config;
}

/**
 * 获取环境变量，支持默认值
 */
function getEnv(key: string, defaultValue?: string): string {
  const value = process.env[key];
  if (value !== undefined) {
    return value;
  }
  
  if (defaultValue !== undefined) {
    return defaultValue;
  }
  
  throw new Error(`环境变量 ${key} 未设置且无默认值`);
}

/**
 * 验证配置
 */
export function validateConfig(config: AppConfig): string[] {
  const errors: string[] = [];
  
  // 必填项验证
  if (!config.feishu.appId) {
    errors.push('飞书App ID未设置 (FEISHU_APP_ID)');
  }
  
  if (!config.feishu.appSecret) {
    errors.push('飞书App Secret未设置 (FEISHU_APP_SECRET)');
  }
  
  if (!config.opencode.apiKey) {
    errors.push('OpenCode API Key未设置 (OPENCODE_API_KEY)');
  }
  
  if (!config.email.sendgrid.apiKey && !config.email.companySmtp.host) {
    errors.push('至少需要配置一种邮件发送方式 (SENDGRID_API_KEY 或 COMPANY_SMTP_HOST)');
  }
  
  // 端口范围验证
  if (config.port < 1 || config.port > 65535) {
    errors.push(`端口号无效: ${config.port}`);
  }
  
  if (config.db.port < 1 || config.db.port > 65535) {
    errors.push(`数据库端口号无效: ${config.db.port}`);
  }
  
  if (config.redis.port < 1 || config.redis.port > 65535) {
    errors.push(`Redis端口号无效: ${config.redis.port}`);
  }
  
  return errors;
}

/**
 * 获取当前环境
 */
export function getEnvironment(): string {
  return process.env.NODE_ENV || 'development';
}

/**
 * 是否为生产环境
 */
export function isProduction(): boolean {
  return getEnvironment() === 'production';
}

/**
 * 是否为开发环境
 */
export function isDevelopment(): boolean {
  return getEnvironment() === 'development';
}

/**
 * 是否为测试环境
 */
export function isTest(): boolean {
  return getEnvironment() === 'test';
}

// 导出默认配置实例
export const config = loadConfig();

// 导出验证结果
export const configErrors = validateConfig(config);

if (configErrors.length > 0) {
  console.warn('配置验证警告:');
  configErrors.forEach(error => console.warn(`  - ${error}`));
  
  if (isProduction()) {
    throw new Error('生产环境配置验证失败');
  }
}