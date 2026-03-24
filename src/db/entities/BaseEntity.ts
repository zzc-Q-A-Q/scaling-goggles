/**
 * 基础实体类
 * 所有数据库实体的基类
 */

import { v4 as uuidv4 } from 'uuid';

export abstract class BaseEntity {
  id: string = uuidv4();
  
  createdAt: Date = new Date();
  updatedAt: Date = new Date();
  
  /**
   * 转换为数据库行
   */
  abstract toRow(): Record<string, any>;
  
  /**
   * 从数据库行创建实体
   */
  abstract fromRow(row: Record<string, any>): this;
  
  /**
   * 获取表名
   */
  abstract getTableName(): string;
  
  /**
   * 获取创建表的SQL
   */
  abstract getCreateTableSQL(): string;
  
  /**
   * 更新更新时间戳
   */
  updateTimestamps() {
    this.updatedAt = new Date();
  }
  
  /**
   * 验证实体数据
   */
  validate(): string[] {
    const errors: string[] = [];
    
    if (!this.id) {
      errors.push('ID不能为空');
    }
    
    if (!this.createdAt) {
      errors.push('创建时间不能为空');
    }
    
    if (!this.updatedAt) {
      errors.push('更新时间不能为空');
    }
    
    return errors;
  }
}

/**
 * 分页参数
 */
export interface PaginationParams {
  page: number;
  pageSize: number;
  orderBy?: string;
  orderDirection?: 'ASC' | 'DESC';
}

/**
 * 分页结果
 */
export interface PaginationResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}