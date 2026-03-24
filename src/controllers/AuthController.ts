/**
 * 认证控制器
 * 处理飞书OAuth认证和相关用户管理
 */

import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { FeishuService, FeishuUserInfo } from '@/services/FeishuService';
import { config } from '@/utils/config';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  name: string;
  feishuOpenId?: string;
  feishuUnionId?: string;
  permissions: string[];
  exp?: number;
}

export class AuthController {
  private feishuService: FeishuService;
  
  constructor() {
    this.feishuService = new FeishuService();
  }

  /**
   * 生成JWT令牌
   */
  private generateToken(userInfo: FeishuUserInfo): string {
    const payload: AuthTokenPayload = {
      userId: userInfo.user_id,
      email: userInfo.email,
      name: userInfo.name,
      feishuOpenId: userInfo.open_id,
      feishuUnionId: userInfo.union_id,
      permissions: ['polish_email', 'view_history', 'send_email'] // 默认权限
    };

    const secret = config.jwt.secret || 'email-polishing-secret-key-change-in-production';
    return jwt.sign(payload, secret, {
      expiresIn: config.jwt.expiresIn
    });
  }

  /**
   * 验证JWT令牌
   */
  verifyToken(token: string): AuthTokenPayload | null {
    try {
      return jwt.verify(token, config.jwt.secret) as AuthTokenPayload;
    } catch (error) {
      console.error('JWT验证失败:', error);
      return null;
    }
  }

  /**
   * 获取飞书OAuth授权URL
   */
  async getOAuthUrl(req: Request, res: Response): Promise<void> {
    try {
      const { state, redirect_uri } = req.query;
      
      // 如果有自定义回调地址，临时更新
      if (redirect_uri) {
        // 注意：实际项目中需要验证redirect_uri的安全性
        this.feishuService = new FeishuService(); // 重新创建服务实例
      }
      
      const authUrl = this.feishuService.generateOAuthUrl(state as string);
      
      res.json({
        success: true,
        data: {
          auth_url: authUrl
        }
      });
    } catch (error) {
      console.error('生成OAuth URL失败:', error);
      res.status(500).json({
        success: false,
        error: '生成认证URL失败',
        details: (error as Error).message
      });
    }
  }

  /**
   * 处理OAuth回调
   */
  async handleOAuthCallback(req: Request, res: Response): Promise<void> {
    try {
      const { code, state } = req.query;
      
      if (!code) {
        throw new Error('缺少授权码(code)参数');
      }
      
      console.log('处理OAuth回调，code:', code, 'state:', state);
      
      // 1. 获取用户访问令牌
      const authResponse = await this.feishuService.handleOAuthCallback(code as string);
      
      // 2. 获取用户信息
      const userInfo = await this.feishuService.getUserInfo(authResponse.access_token);
      
      // 3. 生成JWT令牌
      const token = this.generateToken(userInfo);
      
      // 4. 记录用户登录（实际项目中应该保存到数据库）
      this.logUserLogin(userInfo);
      
      // 5. 返回结果
      res.json({
        success: true,
        data: {
          token,
          user: {
            id: userInfo.user_id,
            name: userInfo.name,
            email: userInfo.email,
            avatar: userInfo.avatar_url,
            department_ids: userInfo.department_ids
          },
          expires_in: config.jwt.expiresIn
        }
      });
    } catch (error) {
      console.error('OAuth回调处理失败:', error);
      res.status(500).json({
        success: false,
        error: '认证失败',
        details: (error as Error).message
      });
    }
  }

  /**
   * 获取当前用户信息
   */
  async getCurrentUser(req: Request, res: Response): Promise<void> {
    try {
      // 从请求头获取令牌
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({
          success: false,
          error: '未提供认证令牌'
        });
        return;
      }
      
      const token = authHeader.substring(7);
      const payload = this.verifyToken(token);
      
      if (!payload) {
        res.status(401).json({
          success: false,
          error: '认证令牌无效或已过期'
        });
        return;
      }
      
      // 获取用户详细信息（从飞书或数据库）
      const userDetail = await this.feishuService.getUserDetail(payload.userId);
      
      res.json({
        success: true,
        data: {
          user: {
            id: userDetail.user_id,
            name: userDetail.name,
            email: userDetail.email,
            avatar: userDetail.avatar_url,
            mobile: userDetail.mobile,
            department_ids: userDetail.department_ids,
            status: userDetail.status
          },
          permissions: payload.permissions
        }
      });
    } catch (error) {
      console.error('获取用户信息失败:', error);
      res.status(500).json({
        success: false,
        error: '获取用户信息失败',
        details: (error as Error).message
      });
    }
  }

  /**
   * 刷新令牌
   */
  async refreshToken(req: Request, res: Response): Promise<void> {
    try {
      const { refresh_token } = req.body;
      
      if (!refresh_token) {
        throw new Error('缺少刷新令牌');
      }
      
      // 注意：飞书OAuth目前不支持refresh_token，这里模拟实现
      // 实际项目中可以基于现有的JWT实现刷新逻辑
      
      // 验证现有令牌
      const oldToken = req.headers.authorization?.substring(7);
      if (!oldToken) {
        throw new Error('缺少原有令牌');
      }
      
      const payload = this.verifyToken(oldToken);
      if (!payload) {
        throw new Error('原有令牌无效');
      }
      
      // 生成新令牌
      const newToken = jwt.sign(
        { ...payload, exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60 },
        config.jwt.secret
      );
      
      res.json({
        success: true,
        data: {
          token: newToken,
          expires_in: '7d'
        }
      });
    } catch (error) {
      console.error('刷新令牌失败:', error);
      res.status(400).json({
        success: false,
        error: '刷新令牌失败',
        details: (error as Error).message
      });
    }
  }

  /**
   * 用户登出
   */
  async logout(_req: Request, res: Response): Promise<void> {
    try {
      // 实际项目中可以在这里记录登出日志
      // 或者将令牌加入黑名单
      
      res.json({
        success: true,
        message: '登出成功'
      });
    } catch (error) {
      console.error('登出失败:', error);
      res.status(500).json({
        success: false,
        error: '登出失败',
        details: (error as Error).message
      });
    }
  }

  /**
   * 验证令牌中间件
   */
  authenticate = (req: Request, res: Response, next: Function): void => {
    try {
      const authHeader = req.headers.authorization;
      
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({
          success: false,
          error: '需要认证'
        });
        return;
      }
      
      const token = authHeader.substring(7);
      const payload = this.verifyToken(token);
      
      if (!payload) {
        res.status(401).json({
          success: false,
          error: '认证令牌无效或已过期'
        });
        return;
      }
      
      // 将用户信息附加到请求对象
      req.user = payload;
      next();
    } catch (error) {
      console.error('认证中间件错误:', error);
      res.status(500).json({
        success: false,
        error: '认证处理失败',
        details: (error as Error).message
      });
    }
  }

  /**
   * 权限检查中间件
   */
  requirePermission = (permission: string) => {
    return (req: Request, res: Response, next: Function): void => {
      try {
        if (!req.user) {
          res.status(401).json({
            success: false,
            error: '需要认证'
          });
          return;
        }
        
        const userPermissions = (req.user as AuthTokenPayload).permissions || [];
        
        if (!userPermissions.includes(permission)) {
          res.status(403).json({
            success: false,
            error: '权限不足',
            required: permission,
            has: userPermissions
          });
          return;
        }
        
        next();
      } catch (error) {
        console.error('权限检查错误:', error);
        res.status(500).json({
          success: false,
          error: '权限检查失败',
        details: (error as Error).message
        });
      }
    };
  }

  /**
   * 记录用户登录
   */
  private logUserLogin(userInfo: FeishuUserInfo): void {
    console.log(`用户登录: ${userInfo.name} (${userInfo.email})`);
    console.log(`用户ID: ${userInfo.user_id}`);
    console.log(`部门: ${userInfo.department_ids?.join(', ') || '无'}`);
    
    // 实际项目中应该保存到数据库
    // 例如：记录登录时间、IP地址、设备信息等
  }

  /**
   * 获取服务状态
   */
  async getServiceStatus(req: Request, res: Response): Promise<void> {
    try {
      const feishuStatus = this.feishuService.getStatus();
      const isValid = await this.feishuService.validate();
      
      res.json({
        success: true,
        data: {
          feishu: {
            ...feishuStatus,
            valid: isValid
          },
          jwt: {
            secret_configured: !!config.jwt.secret && config.jwt.secret !== 'your-jwt-secret-key-change-in-production',
            expires_in: config.jwt.expiresIn
          }
        }
      });
    } catch (error) {
      console.error('获取服务状态失败:', error);
      res.status(500).json({
        success: false,
        error: '获取服务状态失败',
        details: (error as Error).message
      });
    }
  }
}

// 扩展Express Request类型
declare global {
  namespace Express {
    interface Request {
      user?: AuthTokenPayload;
    }
  }
}