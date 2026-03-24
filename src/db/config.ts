/**
 * 数据库配置和连接管理
 * 支持MySQL和Redis连接池
 */

import mysql, { Pool, PoolOptions, PoolConnection } from 'mysql2/promise';
import Redis from 'redis';
import { config } from '@/utils/config';
import { createLogger } from '@/utils/logger';

const logger = createLogger('database');

// MySQL连接池配置
const mysqlPoolConfig: PoolOptions = {
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.name,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  // 连接超时设置
  connectTimeout: 10000, // 10秒
  // 其他优化设置
  charset: 'utf8mb4', // 支持emoji
  timezone: '+08:00', // 中国时区
  // SSL配置（生产环境）
  ssl: config.nodeEnv === 'production' ? { rejectUnauthorized: false } : undefined
};

// Redis客户端配置
const redisConfig = {
  socket: {
    host: config.redis.host,
    port: config.redis.port
  },
  password: config.redis.password || undefined,
  // 连接选项
  retry_strategy: function(options: any) {
    if (options.error && options.error.code === 'ECONNREFUSED') {
      logger.error('Redis连接被拒绝');
      return new Error('Redis服务器拒绝连接');
    }
    if (options.total_retry_time > 1000 * 60 * 60) { // 1小时
      return new Error('重试时间超过1小时');
    }
    if (options.attempt > 10) {
      return undefined; // 停止重试
    }
    // 指数退避
    return Math.min(options.attempt * 100, 3000);
  }
};

/**
 * MySQL连接池单例
 */
class MySQLPool {
  private static instance: Pool | null = null;
  private static isConnecting = false;

  /**
   * 获取MySQL连接池实例
   */
  static async getInstance(): Promise<Pool> {
    if (!this.instance) {
      if (this.isConnecting) {
        // 等待其他连接完成
        await new Promise(resolve => setTimeout(resolve, 100));
        return this.getInstance();
      }
      
      this.isConnecting = true;
      try {
        logger.info('初始化MySQL连接池...', {
          host: config.db.host,
          port: config.db.port,
          database: config.db.name
        });
        
        this.instance = mysql.createPool(mysqlPoolConfig);
        
        // 测试连接
        await this.testConnection();
        
        logger.info('MySQL连接池初始化成功');
      } catch (error) {
        logger.error('MySQL连接池初始化失败:', error);
        this.instance = null;
        throw error;
      } finally {
        this.isConnecting = false;
      }
    }
    
    return this.instance;
  }

  /**
   * 测试数据库连接
   */
  private static async testConnection(): Promise<void> {
    if (!this.instance) {
      throw new Error('MySQL连接池未初始化');
    }
    
    let connection: PoolConnection | null = null;
    try {
      connection = await this.instance.getConnection();
      
      // 执行简单查询
      const [rows] = await connection.query('SELECT 1 as test');
      const result = rows as any[];
      
      if (result.length === 0 || result[0].test !== 1) {
        throw new Error('数据库测试查询失败');
      }
      
      logger.debug('数据库连接测试成功');
    } catch (error) {
      logger.error('数据库连接测试失败:', error);
      throw error;
    } finally {
      if (connection) {
        connection.release();
      }
    }
  }

  /**
   * 关闭连接池
   */
  static async close(): Promise<void> {
    if (this.instance) {
      try {
        await this.instance.end();
        logger.info('MySQL连接池已关闭');
      } catch (error) {
        logger.error('关闭MySQL连接池时出错:', error);
      } finally {
        this.instance = null;
      }
    }
  }

  /**
   * 获取连接状态
   */
  static async getStatus(): Promise<{
    connected: boolean;
    poolSize?: number;
    idleConnections?: number;
    waitingClients?: number;
  }> {
    try {
      const pool = await this.getInstance();
      
      // 获取连接池状态
      const poolInfo = (pool as any).pool || {};
      
      return {
        connected: true,
        poolSize: poolInfo.config?.connectionLimit,
        idleConnections: poolInfo._freeConnections?.length,
        waitingClients: poolInfo._connectionQueue?.length
      };
    } catch (error) {
      return {
        connected: false
      };
    }
  }
}

/**
 * Redis客户端单例
 */
class RedisClient {
  private static instance: any = null;
  private static isConnecting = false;

  /**
   * 获取Redis客户端实例
   */
  static async getInstance(): Promise<any> {
    if (!this.instance) {
      if (this.isConnecting) {
        // 等待其他连接完成
        await new Promise(resolve => setTimeout(resolve, 100));
        return this.getInstance();
      }
      
      this.isConnecting = true;
      try {
        logger.info('初始化Redis客户端...', {
          host: config.redis.host,
          port: config.redis.port
        });
        
        // 创建Redis客户端
        const { createClient } = await import('redis');
        this.instance = createClient(redisConfig);
        
        // 连接Redis
        await this.instance.connect();
        
        // 测试连接
        await this.testConnection();
        
        logger.info('Redis客户端初始化成功');
      } catch (error) {
        logger.error('Redis客户端初始化失败:', error);
        this.instance = null;
        throw error;
      } finally {
        this.isConnecting = false;
      }
    }
    
    return this.instance;
  }

  /**
   * 测试Redis连接
   */
  private static async testConnection(): Promise<void> {
    if (!this.instance) {
      throw new Error('Redis客户端未初始化');
    }
    
    try {
      const pingResult = await this.instance.ping();
      if (pingResult !== 'PONG') {
        throw new Error('Redis PING命令返回异常');
      }
      
      logger.debug('Redis连接测试成功');
    } catch (error) {
      logger.error('Redis连接测试失败:', error);
      throw error;
    }
  }

  /**
   * 关闭Redis客户端
   */
  static async close(): Promise<void> {
    if (this.instance) {
      try {
        await this.instance.quit();
        logger.info('Redis客户端已关闭');
      } catch (error) {
        logger.error('关闭Redis客户端时出错:', error);
      } finally {
        this.instance = null;
      }
    }
  }

  /**
   * 获取Redis状态
   */
  static async getStatus(): Promise<{
    connected: boolean;
    memoryUsage?: number;
    connectedClients?: number;
    uptime?: number;
  }> {
    try {
      const client = await this.getInstance();
      
      // 获取Redis信息
      const info = await client.info();
      const infoLines = info.split('\n');
      
      let memoryUsage = 0;
      let connectedClients = 0;
      let uptime = 0;
      
      for (const line of infoLines) {
        if (line.startsWith('used_memory:')) {
          memoryUsage = parseInt(line.split(':')[1]);
        } else if (line.startsWith('connected_clients:')) {
          connectedClients = parseInt(line.split(':')[1]);
        } else if (line.startsWith('uptime_in_seconds:')) {
          uptime = parseInt(line.split(':')[1]);
        }
      }
      
      return {
        connected: true,
        memoryUsage,
        connectedClients,
        uptime
      };
    } catch (error) {
      return {
        connected: false
      };
    }
  }
}

/**
 * 数据库连接管理器
 */
export class DatabaseManager {
  /**
   * 初始化所有数据库连接
   */
  static async initialize(): Promise<void> {
    logger.info('初始化数据库连接...');
    
    try {
      // 初始化MySQL连接池
      await MySQLPool.getInstance();
      
      // 初始化Redis客户端
      if (config.features.enableCache) {
        await RedisClient.getInstance();
      }
      
      logger.info('数据库连接初始化完成');
    } catch (error) {
      logger.error('数据库连接初始化失败:', error);
      throw error;
    }
  }

  /**
   * 关闭所有数据库连接
   */
  static async shutdown(): Promise<void> {
    logger.info('关闭数据库连接...');
    
    try {
      await MySQLPool.close();
      await RedisClient.close();
      
      logger.info('数据库连接已关闭');
    } catch (error) {
      logger.error('关闭数据库连接时出错:', error);
    }
  }

  /**
   * 获取MySQL连接池
   */
  static async getMySQLPool(): Promise<Pool> {
    return MySQLPool.getInstance();
  }

  /**
   * 获取Redis客户端
   */
  static async getRedisClient(): Promise<any> {
    return RedisClient.getInstance();
  }

  /**
   * 执行MySQL查询
   */
  static async query<T = any>(sql: string, params?: any[]): Promise<T[]> {
    const pool = await MySQLPool.getInstance();
    
    try {
      const [rows] = await pool.query(sql, params);
      return rows as T[];
    } catch (error) {
      logger.error('MySQL查询失败:', { sql, params, error: error.message });
      throw error;
    }
  }

  /**
   * 执行MySQL事务
   */
  static async transaction<T>(
    callback: (connection: PoolConnection) => Promise<T>
  ): Promise<T> {
    const pool = await MySQLPool.getInstance();
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();
      
      const result = await callback(connection);
      
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      logger.error('MySQL事务失败:', error);
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * 获取Redis缓存
   */
  static async getCache(key: string): Promise<any> {
    if (!config.features.enableCache) {
      return null;
    }
    
    try {
      const client = await RedisClient.getInstance();
      const value = await client.get(key);
      
      if (value) {
        return JSON.parse(value);
      }
      
      return null;
    } catch (error) {
      logger.warn('Redis获取缓存失败:', { key, error: error.message });
      return null;
    }
  }

  /**
   * 设置Redis缓存
   */
  static async setCache(key: string, value: any, ttlSeconds?: number): Promise<void> {
    if (!config.features.enableCache) {
      return;
    }
    
    try {
      const client = await RedisClient.getInstance();
      const stringValue = JSON.stringify(value);
      
      if (ttlSeconds) {
        await client.setEx(key, ttlSeconds, stringValue);
      } else {
        await client.set(key, stringValue);
      }
    } catch (error) {
      logger.warn('Redis设置缓存失败:', { key, error: error.message });
    }
  }

  /**
   * 删除Redis缓存
   */
  static async deleteCache(key: string): Promise<void> {
    if (!config.features.enableCache) {
      return;
    }
    
    try {
      const client = await RedisClient.getInstance();
      await client.del(key);
    } catch (error) {
      logger.warn('Redis删除缓存失败:', { key, error: error.message });
    }
  }

  /**
   * 获取数据库状态
   */
  static async getStatus(): Promise<{
    mysql: {
      connected: boolean;
      poolSize?: number;
      idleConnections?: number;
      waitingClients?: number;
    };
    redis: {
      connected: boolean;
      memoryUsage?: number;
      connectedClients?: number;
      uptime?: number;
    };
  }> {
    const mysqlStatus = await MySQLPool.getStatus();
    const redisStatus = await RedisClient.getStatus();
    
    return {
      mysql: mysqlStatus,
      redis: redisStatus
    };
  }
}

/**
 * 数据库错误类型
 */
export class DatabaseError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly sql?: string,
    public readonly params?: any[]
  ) {
    super(message);
    this.name = 'DatabaseError';
  }
}

/**
 * 数据库健康检查
 */
export async function checkDatabaseHealth(): Promise<{
  healthy: boolean;
  mysql: boolean;
  redis: boolean;
  details: {
    mysqlError?: string;
    redisError?: string;
  };
}> {
  const result = {
    healthy: true,
    mysql: false,
    redis: false,
    details: {
      mysqlError: '',
      redisError: ''
    }
  };
  
  // 检查MySQL
  try {
    const pool = await MySQLPool.getInstance();
    const [rows] = await pool.query('SELECT 1 as health_check');
    const checkResult = rows as any[];
    
    if (checkResult.length > 0 && checkResult[0].health_check === 1) {
      result.mysql = true;
    } else {
      result.mysql = false;
      result.details.mysqlError = 'MySQL健康检查查询返回异常结果';
      result.healthy = false;
    }
  } catch (error) {
    result.mysql = false;
    result.details.mysqlError = error.message;
    result.healthy = false;
  }
  
  // 检查Redis
  try {
    if (config.features.enableCache) {
      const client = await RedisClient.getInstance();
      const pingResult = await client.ping();
      
      if (pingResult === 'PONG') {
        result.redis = true;
      } else {
        result.redis = false;
        result.details.redisError = 'Redis PING命令返回异常';
        result.healthy = false;
      }
    } else {
      result.redis = true; // 缓存禁用时视为正常
    }
  } catch (error) {
    result.redis = false;
    result.details.redisError = error.message;
    result.healthy = false;
  }
  
  return result;
}

// 默认导出数据库管理器
export default DatabaseManager;