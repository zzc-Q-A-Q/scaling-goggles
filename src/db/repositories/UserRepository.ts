/**
 * 用户数据访问层
 */

import { BaseRepository } from './BaseRepository';
import { User } from '../entities/User';
import { DatabaseManager } from '../config';
import { createLogger } from '@/utils/logger';

const logger = createLogger('UserRepository');

export class UserRepository extends BaseRepository<User> {
  protected tableName = 'users';
  protected primaryKey = 'id';
  
  protected rowToEntity(row: any): User {
    const user = new User();
    return user.fromRow(row);
  }
  
  protected entityToRow(entity: User): Record<string, any> {
    return entity.toRow();
  }
  
  /**
   * 根据飞书用户ID查找用户
   */
  async findByFeishuUserId(feishuUserId: string): Promise<User | null> {
    try {
      const rows = await DatabaseManager.query(
        'SELECT * FROM users WHERE feishu_user_id = ?',
        [feishuUserId]
      );
      
      if (rows.length === 0) {
        return null;
      }
      
      return this.rowToEntity(rows[0]);
    } catch (error) {
      logger.error('根据飞书用户ID查找用户失败:', { feishuUserId, error: error.message });
      throw error;
    }
  }
  
  /**
   * 根据邮箱查找用户
   */
  async findByEmail(email: string): Promise<User | null> {
    try {
      const rows = await DatabaseManager.query(
        'SELECT * FROM users WHERE email = ?',
        [email]
      );
      
      if (rows.length === 0) {
        return null;
      }
      
      return this.rowToEntity(rows[0]);
    } catch (error) {
      logger.error('根据邮箱查找用户失败:', { email, error: error.message });
      throw error;
    }
  }
  
  /**
   * 创建或更新用户（基于飞书用户ID）
   */
  async upsertByFeishuId(userData: Partial<User>): Promise<User> {
    if (!userData.feishuUserId) {
      throw new Error('飞书用户ID不能为空');
    }
    
    const existingUser = await this.findByFeishuUserId(userData.feishuUserId);
    
    if (existingUser) {
      // 更新现有用户
      const updateData = {
        email: userData.email || existingUser.email,
        displayName: userData.displayName || existingUser.displayName,
        avatarUrl: userData.avatarUrl || existingUser.avatarUrl,
        permissions: userData.permissions || existingUser.permissions
      };
      
      await this.update(existingUser.id, updateData);
      
      // 重新获取更新后的用户
      const updatedUser = await this.findById(existingUser.id);
      return updatedUser!;
    } else {
      // 创建新用户
      const newUser = new User({
        feishuUserId: userData.feishuUserId,
        email: userData.email || '',
        displayName: userData.displayName || '',
        avatarUrl: userData.avatarUrl || '',
        permissions: userData.permissions || {
          canSendEmail: true,
          canUseAI: true,
          canManageTemplates: false,
          canManageKnowledge: false,
          canViewAnalytics: false
        }
      });
      
      // 验证用户数据
      const errors = newUser.validate();
      if (errors.length > 0) {
        throw new Error(`用户数据验证失败: ${errors.join(', ')}`);
      }
      
      return await this.create(newUser);
    }
  }
  
  /**
   * 更新用户权限
   */
  async updatePermissions(userId: string, permissions: Partial<User['permissions']>): Promise<boolean> {
    try {
      const user = await this.findById(userId);
      if (!user) {
        throw new Error(`用户不存在: ${userId}`);
      }
      
      // 合并权限
      const newPermissions = {
        ...user.permissions,
        ...permissions
      };
      
      return await this.update(userId, { permissions: newPermissions });
    } catch (error) {
      logger.error('更新用户权限失败:', { userId, permissions, error: error.message });
      throw error;
    }
  }
  
  /**
   * 检查用户是否有指定权限
   */
  async hasPermission(userId: string, permission: keyof User['permissions']): Promise<boolean> {
    try {
      const user = await this.findById(userId);
      if (!user) {
        return false;
      }
      
      return user.hasPermission(permission);
    } catch (error) {
      logger.error('检查用户权限失败:', { userId, permission, error: error.message });
      return false;
    }
  }
  
  /**
   * 搜索用户（按姓名或邮箱）
   */
  async search(query: string, limit: number = 10): Promise<User[]> {
    try {
      const rows = await DatabaseManager.query(
        `SELECT * FROM users WHERE email LIKE ? OR display_name LIKE ? LIMIT ?`,
        [`%${query}%`, `%${query}%`, limit]
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error('搜索用户失败:', { query, limit, error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取用户统计信息
   */
  async getStats(): Promise<{
    totalUsers: number;
    activeUsers: number; // 最近30天有活动的用户
    adminUsers: number;
  }> {
    try {
      const totalResult = await DatabaseManager.query(
        'SELECT COUNT(*) as total FROM users'
      );
      const totalUsers = totalResult[0].total;
      
      // 最近30天有活动的用户（简化：有updated_at记录）
      const activeResult = await DatabaseManager.query(
        `SELECT COUNT(*) as active FROM users 
         WHERE updated_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`
      );
      const activeUsers = activeResult[0].active;
      
      // 管理员用户（有管理权限）
      const adminResult = await DatabaseManager.query(
        `SELECT COUNT(*) as admin FROM users 
         WHERE JSON_EXTRACT(permissions, '$.canManageTemplates') = true 
         AND JSON_EXTRACT(permissions, '$.canManageKnowledge') = true`
      );
      const adminUsers = adminResult[0].admin;
      
      return {
        totalUsers,
        activeUsers,
        adminUsers
      };
    } catch (error) {
      logger.error('获取用户统计信息失败:', { error: error.message });
      throw error;
    }
  }
  
  /**
   * 获取用户角色分布
   */
  async getRoleDistribution(): Promise<{
    admin: number;
    user: number;
    guest: number;
  }> {
    try {
      const users = await this.findAll();
      
      let admin = 0;
      let user = 0;
      let guest = 0;
      
      users.forEach(u => {
        const role = u.getRole();
        if (role === 'admin') admin++;
        else if (role === 'user') user++;
        else guest++;
      });
      
      return { admin, user, guest };
    } catch (error) {
      logger.error('获取用户角色分布失败:', { error: error.message });
      throw error;
    }
  }
}

// 导出单例实例
export const userRepository = new UserRepository();