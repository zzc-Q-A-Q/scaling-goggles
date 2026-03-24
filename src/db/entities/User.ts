/**
 * 用户实体
 */

import { BaseEntity } from './BaseEntity';
import crypto from 'crypto';

export interface UserPermissions {
  canSendEmail: boolean;
  canUseAI: boolean;
  canManageTemplates: boolean;
  canManageKnowledge: boolean;
  canViewAnalytics: boolean;
}

export class User extends BaseEntity {
  feishuUserId: string = '';
  email: string = '';
  displayName: string = '';
  avatarUrl: string = '';
  permissions: UserPermissions = {
    canSendEmail: true,
    canUseAI: true,
    canManageTemplates: false,
    canManageKnowledge: false,
    canViewAnalytics: false
  };
  
  // 额外字段（不在数据库中，用于业务逻辑）
  accessToken?: string;
  refreshToken?: string;
  lastLoginAt?: Date;
  
  constructor(data?: Partial<User>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    if (!this.id) {
      this.id = crypto.randomUUID();
    }
  }
  
  getTableName(): string {
    return 'users';
  }
  
  getCreateTableSQL(): string {
    return `CREATE TABLE users (
  id VARCHAR(36) PRIMARY KEY,
  feishu_user_id VARCHAR(64) UNIQUE NOT NULL,
  email VARCHAR(255) NOT NULL,
  display_name VARCHAR(100),
  avatar_url TEXT,
  permissions JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);`;
  }
  
  toRow(): Record<string, any> {
    return {
      id: this.id,
      feishu_user_id: this.feishuUserId,
      email: this.email,
      display_name: this.displayName,
      avatar_url: this.avatarUrl,
      permissions: JSON.stringify(this.permissions),
      created_at: this.createdAt,
      updated_at: this.updatedAt
    };
  }
  
  fromRow(row: Record<string, any>): this {
    this.id = row.id;
    this.feishuUserId = row.feishu_user_id;
    this.email = row.email;
    this.displayName = row.display_name || '';
    this.avatarUrl = row.avatar_url || '';
    
    try {
      this.permissions = row.permissions ? JSON.parse(row.permissions) : {
        canSendEmail: true,
        canUseAI: true,
        canManageTemplates: false,
        canManageKnowledge: false,
        canViewAnalytics: false
      };
    } catch (error) {
      this.permissions = {
        canSendEmail: true,
        canUseAI: true,
        canManageTemplates: false,
        canManageKnowledge: false,
        canViewAnalytics: false
      };
    }
    
    this.createdAt = new Date(row.created_at);
    this.updatedAt = new Date(row.updated_at);
    
    return this;
  }
  
  validate(): string[] {
    const errors = super.validate();
    
    if (!this.feishuUserId) {
      errors.push('飞书用户ID不能为空');
    }
    
    if (!this.email) {
      errors.push('邮箱不能为空');
    } else if (!this.isValidEmail(this.email)) {
      errors.push('邮箱格式无效');
    }
    
    if (this.displayName && this.displayName.length > 100) {
      errors.push('显示名称不能超过100个字符');
    }
    
    return errors;
  }
  
  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
  
  /**
   * 检查用户是否有指定权限
   */
  hasPermission(permission: keyof UserPermissions): boolean {
    return this.permissions[permission] === true;
  }
  
  /**
   * 授予权限
   */
  grantPermission(permission: keyof UserPermissions): void {
    this.permissions[permission] = true;
    this.updateTimestamps();
  }
  
  /**
   * 撤销权限
   */
  revokePermission(permission: keyof UserPermissions): void {
    this.permissions[permission] = false;
    this.updateTimestamps();
  }
  
  /**
   * 获取用户角色（简化）
   */
  getRole(): 'admin' | 'user' | 'guest' {
    if (this.permissions.canManageTemplates && this.permissions.canManageKnowledge) {
      return 'admin';
    } else if (this.permissions.canSendEmail && this.permissions.canUseAI) {
      return 'user';
    } else {
      return 'guest';
    }
  }
  
  /**
   * 转换为API响应格式
   */
  toResponse(): any {
    return {
      id: this.id,
      email: this.email,
      displayName: this.displayName,
      avatarUrl: this.avatarUrl,
      permissions: this.permissions,
      role: this.getRole(),
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString()
    };
  }
}