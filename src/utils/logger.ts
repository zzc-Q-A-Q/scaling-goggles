/**
 * 日志工具
 * 基于Winston的日志系统
 */

import winston from 'winston';
import path from 'path';
import { config } from './config';

// 定义日志级别
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// 根据环境定义日志级别
const getLevel = () => {
  const env = config.nodeEnv || 'development';
  return env === 'development' ? 'debug' : 'info';
};

// 定义日志格式
const format = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
    return `${timestamp} [${level.toUpperCase()}] ${message}${metaStr}`;
  })
);

// 定义控制台输出格式（开发环境更友好）
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
    return `${timestamp} [${level}] ${message}${metaStr}`;
  })
);

// 创建默认logger
const logger = winston.createLogger({
  level: getLevel(),
  levels,
  format,
  defaultMeta: { service: 'email-polishing-service' },
  transports: [
    // 控制台输出
    new winston.transports.Console({
      format: consoleFormat,
    }),
  ],
});

// 生产环境添加文件输出
if (config.nodeEnv === 'production' && config.log.file) {
  const logDir = path.dirname(config.log.file);
  
  // 错误日志文件
  logger.add(
    new winston.transports.File({
      filename: config.log.file.replace('.log', '-error.log'),
      level: 'error',
      maxsize: 5242880, // 5MB
      maxFiles: 5,
    })
  );
  
  // 所有日志文件
  logger.add(
    new winston.transports.File({
      filename: config.log.file,
      maxsize: 5242880, // 5MB
      maxFiles: 10,
    })
  );
}

// 开发环境添加调试文件
if (config.nodeEnv === 'development' && config.log.file) {
  logger.add(
    new winston.transports.File({
      filename: config.log.file.replace('.log', '-debug.log'),
      level: 'debug',
      maxsize: 5242880, // 5MB
      maxFiles: 3,
    })
  );
}

/**
 * 创建指定标签的logger
 */
export function createLogger(label: string) {
  return {
    error: (message: string, meta?: any) => {
      logger.error(`[${label}] ${message}`, meta);
    },
    warn: (message: string, meta?: any) => {
      logger.warn(`[${label}] ${message}`, meta);
    },
    info: (message: string, meta?: any) => {
      logger.info(`[${label}] ${message}`, meta);
    },
    http: (message: string, meta?: any) => {
      logger.http(`[${label}] ${message}`, meta);
    },
    debug: (message: string, meta?: any) => {
      logger.debug(`[${label}] ${message}`, meta);
    },
    log: (level: string, message: string, meta?: any) => {
      logger.log(level, `[${label}] ${message}`, meta);
    },
  };
}

/**
 * 获取默认logger实例
 */
export function getLogger() {
  return logger;
}

/**
 * 设置日志级别
 */
export function setLogLevel(level: string) {
  logger.level = level;
}

/**
 * 日志流（用于Express中间件）
 */
export const stream = {
  write: (message: string) => {
    logger.http(message.trim());
  },
};

// 导出默认logger
export default logger;