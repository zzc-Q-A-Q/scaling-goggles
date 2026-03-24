/**
 * 用户业务服务层
 * 处理用户认证、权限管理和飞书OAuth集成
 */

import { User } from '@/db/entities/User';
import { userRepository } from '@/db/repositories/UserRepository';
import { FeishuService, FeishuUserInfo, FeishuAuthResponse } from './FeishuService';
import { createLogger } from '@/utils/logger';
import jwt from 'jsonwebtoken';
import { config } from '@/utils/config';

const logger = createLogger('UserService');

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  tokenType: string;
}

export interface LoginResult {
  user: User;
  tokens: AuthTokens;
  isNewUser: boolean;
}

export interface UserStats {
  totalEmails: number;
  sentEmails: number;
  draftEmails: number;
  avgImprovementRatio: number;
  mostUsedScenario?: string;
  lastActiveAt?: Date;
}

export class UserService {
  private feishuService: FeishuService;
  private jwtSecret: string;
  
  constructor() {
    this.feishuService = new FeishuService();
    this.jwtSecret = config.auth.jwtSecret || 'email-polishing-secret-key-change-in-production';
  }
  
  /**
   * 生成OAuth授权URL
   */
  generateOAuthUrl(state?: string): string {
    return this.feishuService.generateOAuthUrl(state);
  }
  
  /**
   * 处理OAuth回调，登录或注册用户
   */
  async handleOAuthCallback(code: string): Promise<LoginResult> {
    logger.info('处理OAuth回调', { codeLength: code.length });
    
    try {
      // 1. 获取飞书访问令牌
      const authResponse: FeishuAuthResponse = await this.feishuService.handleOAuthCallback(code);
      logger.debug('获取到飞书访问令牌');
      
      // 2. 获取飞书用户信息
      const feishuUserInfo: FeishuUserInfo = await this.feishuService.getUserInfo(authResponse.access_token);
      logger.info('获取到飞书用户信息', { 
        userId: feishuUserInfo.user_id, 
        name: feishuUserInfo.name,
        email: feishuUserInfo.email 
      });
      
      // 3. 同步用户到本地数据库
      const user = await this.syncUserFromFeishu(feishuUserInfo, authResponse);
      const isNewUser = !user.createdAt || (Date.now() - user.createdAt.getTime()) < 60000; // 1分钟内创建视为新用户
      
      // 4. 生成JWT令牌
      const tokens = this.generateAuthTokens(user, authResponse);
      
      // 5. 更新用户最后登录时间
      await this.updateLastLogin(user.id);
      
      logger.info('用户登录成功', { 
        userId: user.id, 
        isNewUser,
        email: user.email 
      });
      
      return {
        user,
        tokens,
        isNewUser
      };
    } catch (error) {
      logger.error('OAuth回调处理失败:', error);
      throw new Error(`登录失败: ${error.message}`);
    }
  }
  
  /**
   * 将飞书用户信息同步到本地数据库
   */
  private async syncUserFromFeishu(
    feishuUserInfo: FeishuUserInfo, 
    authResponse?: FeishuAuthResponse
  ): Promise<User> {
    const userData = {
      feishuUserId: feishuUserInfo.user_id,
      email: feishuUserInfo.email,
      displayName: feishuUserInfo.name,
      avatarUrl: feishuUserInfo.avatar_url || feishuUserInfo.avatar_big || '',
      // 可选：存储访问令牌（加密）
      accessToken: authResponse?.access_token,
      refreshToken: authResponse?.refresh_token,
      lastLoginAt: new Date()
    };
    
    // 使用Repository创建或更新用户
    return await userRepository.upsertByFeishuId(userData);
  }
  
  /**
   * 生成JWT认证令牌
   */
  private generateAuthTokens(user: User, feishuAuth?: FeishuAuthResponse): AuthTokens {
    const jwtPayload = {
      sub: user.id,
      email: user.email,
      feishuUserId: user.feishuUserId,
      permissions: user.permissions,
      role: user.getRole()
    };
    
    const accessToken = jwt.sign(jwtPayload, this.jwtSecret, {
      expiresIn: config.auth.accessTokenExpiry || '24h'
    });
    
    const refreshToken = feishuAuth?.refresh_token || jwt.sign(
      { sub: user.id, type: 'refresh' },
      this.jwtSecret,
      { expiresIn: config.auth.refreshTokenExpiry || '7d' }
    );
    
    return {
      accessToken,
      refreshToken,
      expiresIn: config.auth.accessTokenExpirySeconds || 86400, // 24小时
      tokenType: 'Bearer'
    };
  }
  
  /**
   * 更新用户最后登录时间
   */
  private async updateLastLogin(userId: string): Promise<void> {
    try {
      await userRepository.update(userId, { lastLoginAt: new Date() });
    } catch (error) {
      logger.warn('更新用户最后登录时间失败:', { userId, error: error.message });
    }
  }
  
  /**
   * 验证JWT令牌
   */
  async verifyToken(token: string): Promise<User | null> {
    try {
      const decoded = jwt.verify(token, this.jwtSecret) as any;
      
      if (!decoded.sub) {
        return null;
      }
      
      const user = await userRepository.findById(decoded.sub);
      if (!user) {
        return null;
      }
      
      // 可选：检查令牌是否在黑名单中
      // 可选：检查用户状态是否正常
      
      return user;
    } catch (error) {
      logger.debug('JWT令牌验证失败:', error.message);
      return null;
    }
  }
  
  /**
   * 刷新访问令牌
   */
  async refreshToken(refreshToken: string): Promise<AuthTokens | null> {
    try {
      // 尝试解码刷新令牌
      const decoded = jwt.verify(refreshToken, this.jwtSecret) as any;
      
      if (!decoded.sub || decoded.type !== 'refresh') {
        return null;
      }
      
      const user = await userRepository.findById(decoded.sub);
      if (!user) {
        return null;
      }
      
      // 生成新的访问令牌
      return this.generateAuthTokens(user);
    } catch (error) {
      logger.debug('刷新令牌失败:', error.message);
      return null;
    }
  }
  
  /**
   * 获取用户详情
   */
  async getUserById(userId: string): Promise<User | null> {
    return await userRepository.findById(userId);
  }
  
  /**
   * 根据飞书用户ID获取用户
   */
  async getUserByFeishuId(feishuUserId: string): Promise<User | null> {
    return await userRepository.findByFeishuUserId(feishuUserId);
  }
  
  /**
   * 更新用户信息
   */
  async updateUser(userId: string, updates: Partial<User>): Promise<boolean> {
    // 移除不允许更新的字段
    const { id, feishuUserId, createdAt, ...allowedUpdates } = updates as any;
    
    if (Object.keys(allowedUpdates).length === 0) {
      return false;
    }
    
    return await userRepository.update(userId, allowedUpdates);
  }
  
  /**
   * 更新用户权限
   */
  async updateUserPermissions(
    userId: string, 
    permissions: Partial<User['permissions']>,
    updaterUserId: string
  ): Promise<boolean> {
    // 检查更新者是否有权限
    const updater = await userRepository.findById(updaterUserId);
    if (!updater || !updater.hasPermission('canManageTemplates')) {
      throw new Error('没有权限管理用户权限');
    }
    
    return await userRepository.updatePermissions(userId, permissions);
  }
  
  /**
   * 检查用户权限
   */
  async checkPermission(
    userId: string, 
    permission: keyof User['permissions']
  ): Promise<boolean> {
    return await userRepository.hasPermission(userId, permission);
  }
  
  /**
   * 搜索用户
   */
  async searchUsers(query: string, limit: number = 10): Promise<User[]> {
    return await userRepository.search(query, limit);
  }
  
  /**
   * 获取用户统计信息
   */
  async getUserStats(userId: string): Promise<UserStats> {
    // 这里需要集成EmailRecordRepository的统计功能
    // 暂时返回简化数据
    const user = await userRepository.findById(userId);
    
    if (!user) {
      throw new Error('用户不存在');
    }
    
    // TODO: 集成邮件统计
    return {
      totalEmails: 0,
      sentEmails: 0,
      draftEmails: 0,
      avgImprovementRatio: 0,
      lastActiveAt: user.lastLoginAt
    };
  }
  
  /**
   * 获取系统用户统计
   */
  async getSystemUserStats(): Promise<{
    totalUsers: number;
    activeUsers: number;
    adminUsers: number;
    roleDistribution: { admin: number; user: number; guest: number };
  }> {
    const stats = await userRepository.getStats();
    const roleDistribution = await userRepository.getRoleDistribution();
    
    return {
      totalUsers: stats.totalUsers,
      activeUsers: stats.activeUsers,
      adminUsers: stats.adminUsers,
      roleDistribution
    };
  }
  
  /**
   * 验证飞书服务状态
   */
  async validateFeishuService(): Promise<boolean> {
    try {
      return await this.feishuService.validate();
    } catch (error) {
      logger.error('飞书服务验证失败:', error);
      return false;
    }
  }
  
  /**
   * 获取飞书服务状态
   */
  getFeishuServiceStatus() {
    return this.feishuService.getStatus();
  }
  
  /**
   * 获取用户飞书邮件历史
   */
  async getUserEmailHistory(
    userAccessToken: string,
    options: {
      limit?: number;
      startDate?: string;
      endDate?: string;
    } = {}
  ) {
    return await this.feishuService.getUserEmailHistory(userAccessToken, options);
  }
  
  /**
   * 发送润色结果通知到飞书
   */
  async sendPolishResultNotification(
    userId: string,
    polishResult: any,
    emailSubject?: string
  ) {
    return await this.feishuService.sendPolishResultNotification(userId, polishResult, emailSubject);
  }
  
  /**
   * 注销用户（软删除）
   */
  async deactivateUser(userId: string, deactivatorUserId: string): Promise<boolean> {
    // 检查权限
    const deactivator = await userRepository.findById(deactivatorUserId);
    if (!deactivator || !deactivator.hasPermission('canManageTemplates')) {
      throw new Error('没有权限停用用户');
    }
    
    // 不能停用自己
    if (userId === deactivatorUserId) {
      throw new Error('不能停用自己的账户');
    }
    
    // 更新用户权限为最低
    return await userRepository.updatePermissions(userId, {
      canSendEmail: false,
      canUseAI: false,
      canManageTemplates: false,
      canManageKnowledge: false,
      canViewAnalytics: false
    });
  }
  
  /**
   * 导出用户数据（GDPR合规）
   */
  async exportUserData(userId: string): Promise<any> {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new Error('用户不存在');
    }
    
    // TODO: 集成邮件记录导出
    return {
      user: user.toResponse(),
      // emailRecords: [], // 需要集成EmailRecordRepository
      exportedAt: new Date().toISOString()
    };
  }
}

// 导出单例实例
export const userService = new UserService();