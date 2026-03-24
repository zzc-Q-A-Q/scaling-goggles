/**
 * JWT认证中间件
 * 使用UserService验证令牌并附加用户信息到请求对象
 */

import { Request, Response, NextFunction } from 'express';
import { UserService } from '@/services/UserService';
import { createLogger } from '@/utils/logger';

const logger = createLogger('AuthMiddleware');
const userService = new UserService();

// 扩展Express Request类型
declare global {
  namespace Express {
    interface Request {
      user?: {
        sub: string;            // JWT标准主题声明 (用户ID)
        userId: string;         // 用户ID (兼容旧代码)
        user?: any;             // 完整的用户对象 (可选)
        permissions?: string[]; // 用户权限
      };
    }
  }
}

/**
 * JWT认证中间件
 * 验证Authorization头中的Bearer令牌，附加用户信息到req.user
 */
export const authenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: '需要认证令牌',
        code: 'MISSING_TOKEN'
      });
      return;
    }
    
    const token = authHeader.substring(7);
    
    // 验证令牌
    const user = await userService.verifyToken(token);
    if (!user) {
      res.status(401).json({
        success: false,
        error: '认证令牌无效或已过期',
        code: 'INVALID_TOKEN'
      });
      return;
    }
    
    // 检查用户状态
    if (user.status !== 'active') {
      res.status(403).json({
        success: false,
        error: '用户账户已被停用',
        code: 'USER_INACTIVE'
      });
      return;
    }
    
    // 附加用户信息到请求对象
    req.user = {
      sub: user.id,           // JWT标准主题声明
      userId: user.id,        // 兼容旧代码
      user: user,             // 完整的用户对象
      permissions: user.permissions ? Object.keys(user.permissions).filter(k => user.permissions[k as keyof typeof user.permissions]) : []
    };
    
    logger.debug('用户认证成功', { userId: user.id, email: user.email });
    next();
  } catch (error) {
    logger.error('认证中间件错误:', error);
    res.status(500).json({
      success: false,
      error: '认证处理失败',
      details: error.message,
      code: 'AUTH_ERROR'
    });
  }
};

/**
 * 权限检查中间件工厂函数
 * 检查用户是否拥有指定权限
 */
export const requirePermission = (permission: string) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: '需要认证',
          code: 'UNAUTHORIZED'
        });
        return;
      }
      
      const userPermissions = req.user.permissions || [];
      
      if (!userPermissions.includes(permission)) {
        logger.warn('权限不足', { 
          userId: req.user.userId, 
          required: permission, 
          has: userPermissions 
        });
        
        res.status(403).json({
          success: false,
          error: '权限不足',
          required: permission,
          has: userPermissions,
          code: 'INSUFFICIENT_PERMISSIONS'
        });
        return;
      }
      
      next();
    } catch (error) {
      logger.error('权限检查错误:', error);
      res.status(500).json({
        success: false,
        error: '权限检查失败',
        details: error.message,
        code: 'PERMISSION_CHECK_ERROR'
      });
    }
  };
};

/**
 * 可选认证中间件
 * 如果提供了令牌则验证，但不强制要求认证
 */
export const optionalAuthenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      // 没有令牌，继续处理（用户为匿名）
      next();
      return;
    }
    
    const token = authHeader.substring(7);
    const user = await userService.verifyToken(token);
    
    if (user && user.status === 'active') {
      req.user = {
        sub: user.id,
        userId: user.id,
        user: user,
        permissions: user.permissions ? Object.keys(user.permissions).filter(k => user.permissions[k as keyof typeof user.permissions]) : []
      };
    }
    
    next();
  } catch (error) {
    // 令牌无效，但继续处理（用户为匿名）
    logger.debug('可选认证失败，继续匿名访问:', error.message);
    next();
  }
};

/**
 * 管理员权限检查中间件
 * 要求用户拥有canManageTemplates权限
 */
export const requireAdmin = requirePermission('canManageTemplates');

/**
 * 分析员权限检查中间件
 * 要求用户拥有canViewAnalytics权限
 */
export const requireAnalyst = requirePermission('canViewAnalytics');