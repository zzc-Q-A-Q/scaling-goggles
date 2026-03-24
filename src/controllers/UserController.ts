/**
 * 用户控制器
 * 处理用户相关的REST API
 */

import { Request, Response } from 'express';
import { userService } from '@/services/UserService';
import { createLogger } from '@/utils/logger';

const logger = createLogger('UserController');

export class UserController {
  /**
   * 获取当前用户信息
   */
  async getCurrentUser(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub; // 从JWT中间件获取
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      const user = await userService.getUserById(userId);
      if (!user) {
        res.status(404).json({ error: '用户不存在' });
        return;
      }
      
      res.json({
        success: true,
        data: user.toResponse()
      });
    } catch (error) {
      logger.error('获取当前用户信息失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取用户信息失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取用户详情（管理员）
   */
  async getUserById(req: Request, res: Response): Promise<void> {
    try {
      const requestingUserId = (req as any).user?.sub;
      const targetUserId = req.params.id;
      
      if (!requestingUserId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 检查权限：只能查看自己，除非是管理员
      if (requestingUserId !== targetUserId) {
        const hasPermission = await userService.checkPermission(requestingUserId, 'canManageTemplates');
        if (!hasPermission) {
          res.status(403).json({ error: '没有权限查看其他用户信息' });
          return;
        }
      }
      
      const user = await userService.getUserById(targetUserId);
      if (!user) {
        res.status(404).json({ error: '用户不存在' });
        return;
      }
      
      res.json({
        success: true,
        data: user.toResponse()
      });
    } catch (error) {
      logger.error('获取用户详情失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取用户详情失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 更新用户信息
   */
  async updateUser(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const targetUserId = req.params.id;
      const updates = req.body;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 只能更新自己的信息，除非是管理员
      if (userId !== targetUserId) {
        const hasPermission = await userService.checkPermission(userId, 'canManageTemplates');
        if (!hasPermission) {
          res.status(403).json({ error: '没有权限更新其他用户信息' });
          return;
        }
      }
      
      // 移除不允许更新的字段
      const { id, feishuUserId, createdAt, ...allowedUpdates } = updates;
      
      const success = await userService.updateUser(targetUserId, allowedUpdates);
      if (!success) {
        res.status(400).json({ 
          success: false, 
          error: '更新用户信息失败，可能没有提供有效变更' 
        });
        return;
      }
      
      // 获取更新后的用户信息
      const updatedUser = await userService.getUserById(targetUserId);
      
      res.json({
        success: true,
        data: updatedUser?.toResponse(),
        message: '用户信息更新成功'
      });
    } catch (error) {
      logger.error('更新用户信息失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '更新用户信息失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 更新用户权限（管理员）
   */
  async updateUserPermissions(req: Request, res: Response): Promise<void> {
    try {
      const adminUserId = (req as any).user?.sub;
      const targetUserId = req.params.id;
      const { permissions } = req.body;
      
      if (!adminUserId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 验证权限数据
      if (!permissions || typeof permissions !== 'object') {
        res.status(400).json({ error: '无效的权限数据' });
        return;
      }
      
      const success = await userService.updateUserPermissions(
        targetUserId, 
        permissions, 
        adminUserId
      );
      
      if (!success) {
        res.status(400).json({ 
          success: false, 
          error: '更新用户权限失败' 
        });
        return;
      }
      
      res.json({
        success: true,
        message: '用户权限更新成功'
      });
    } catch (error) {
      logger.error('更新用户权限失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '更新用户权限失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 搜索用户
   */
  async searchUsers(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const { query, limit = 10 } = req.query;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 检查搜索权限
      const hasPermission = await userService.checkPermission(userId, 'canManageTemplates');
      if (!hasPermission) {
        res.status(403).json({ error: '没有权限搜索用户' });
        return;
      }
      
      if (!query || typeof query !== 'string' || query.trim().length === 0) {
        res.status(400).json({ error: '搜索查询不能为空' });
        return;
      }
      
      const users = await userService.searchUsers(query, parseInt(limit as string) || 10);
      
      res.json({
        success: true,
        data: users.map(user => user.toResponse()),
        total: users.length
      });
    } catch (error) {
      logger.error('搜索用户失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '搜索用户失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取用户统计信息
   */
  async getUserStats(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const targetUserId = req.params.id || userId;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 只能查看自己的统计，除非是管理员
      if (userId !== targetUserId) {
        const hasPermission = await userService.checkPermission(userId, 'canViewAnalytics');
        if (!hasPermission) {
          res.status(403).json({ error: '没有权限查看其他用户统计' });
          return;
        }
      }
      
      const stats = await userService.getUserStats(targetUserId);
      
      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      logger.error('获取用户统计信息失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取用户统计信息失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取系统用户统计（管理员）
   */
  async getSystemUserStats(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 检查权限
      const hasPermission = await userService.checkPermission(userId, 'canViewAnalytics');
      if (!hasPermission) {
        res.status(403).json({ error: '没有权限查看系统统计' });
        return;
      }
      
      const stats = await userService.getSystemUserStats();
      
      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      logger.error('获取系统用户统计失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取系统用户统计失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 导出用户数据（GDPR合规）
   */
  async exportUserData(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      const targetUserId = req.params.id || userId;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 只能导出自己的数据，除非是管理员
      if (userId !== targetUserId) {
        const hasPermission = await userService.checkPermission(userId, 'canManageTemplates');
        if (!hasPermission) {
          res.status(403).json({ error: '没有权限导出其他用户数据' });
          return;
        }
      }
      
      const userData = await userService.exportUserData(targetUserId);
      
      // 设置响应头，触发文件下载
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="user-data-${targetUserId}-${Date.now()}.json"`);
      
      res.json({
        success: true,
        data: userData
      });
    } catch (error) {
      logger.error('导出用户数据失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '导出用户数据失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 停用用户（管理员）
   */
  async deactivateUser(req: Request, res: Response): Promise<void> {
    try {
      const adminUserId = (req as any).user?.sub;
      const targetUserId = req.params.id;
      
      if (!adminUserId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      const success = await userService.deactivateUser(targetUserId, adminUserId);
      
      if (!success) {
        res.status(400).json({ 
          success: false, 
          error: '停用用户失败' 
        });
        return;
      }
      
      res.json({
        success: true,
        message: '用户已停用'
      });
    } catch (error) {
      logger.error('停用用户失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '停用用户失败',
        details: error.message 
      });
    }
  }
  
  /**
   * 获取飞书服务状态
   */
  async getFeishuServiceStatus(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.sub;
      
      if (!userId) {
        res.status(401).json({ error: '未认证' });
        return;
      }
      
      // 检查权限
      const hasPermission = await userService.checkPermission(userId, 'canViewAnalytics');
      if (!hasPermission) {
        res.status(403).json({ error: '没有权限查看服务状态' });
        return;
      }
      
      const status = userService.getFeishuServiceStatus();
      const isValid = await userService.validateFeishuService();
      
      res.json({
        success: true,
        data: {
          ...status,
          valid: isValid
        }
      });
    } catch (error) {
      logger.error('获取飞书服务状态失败:', error);
      res.status(500).json({ 
        success: false, 
        error: '获取飞书服务状态失败',
        details: error.message 
      });
    }
  }
}

// 导出单例实例
export const userController = new UserController();