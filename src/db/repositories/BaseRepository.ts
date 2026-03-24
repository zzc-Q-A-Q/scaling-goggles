/**
 * 基础Repository抽象类
 * 提供通用的CRUD操作
 */

import { DatabaseManager } from '../config';
import { PaginationParams, PaginationResult } from '../entities/BaseEntity';
import { createLogger } from '@/utils/logger';

const logger = createLogger('repository');

export abstract class BaseRepository<T> {
  protected abstract tableName: string;
  protected abstract primaryKey: string;
  
  /**
   * 将数据库行转换为实体
   */
  protected abstract rowToEntity(row: any): T;
  
  /**
   * 将实体转换为数据库行
   */
  protected abstract entityToRow(entity: T): Record<string, any>;
  
  /**
   * 根据ID查找实体
   */
  async findById(id: string | number): Promise<T | null> {
    try {
      const rows = await DatabaseManager.query(
        `SELECT * FROM ${this.tableName} WHERE ${this.primaryKey} = ?`,
        [id]
      );
      
      if (rows.length === 0) {
        return null;
      }
      
      return this.rowToEntity(rows[0]);
    } catch (error) {
      logger.error(`查找${this.tableName}失败:`, { id, error: error.message });
      throw error;
    }
  }
  
  /**
   * 查找所有实体
   */
  async findAll(): Promise<T[]> {
    try {
      const rows = await DatabaseManager.query(
        `SELECT * FROM ${this.tableName} ORDER BY ${this.primaryKey}`
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error(`查找所有${this.tableName}失败:`, { error: error.message });
      throw error;
    }
  }
  
  /**
   * 分页查询
   */
  async paginate(params: PaginationParams): Promise<PaginationResult<T>> {
    const { page = 1, pageSize = 20, orderBy = this.primaryKey, orderDirection = 'DESC' } = params;
    const offset = (page - 1) * pageSize;
    
    try {
      // 查询总数
      const countResult = await DatabaseManager.query(
        `SELECT COUNT(*) as total FROM ${this.tableName}`
      );
      const total = countResult[0].total;
      
      // 查询数据
      const rows = await DatabaseManager.query(
        `SELECT * FROM ${this.tableName} ORDER BY ${orderBy} ${orderDirection} LIMIT ? OFFSET ?`,
        [pageSize, offset]
      );
      
      const items = rows.map((row: any) => this.rowToEntity(row));
      const totalPages = Math.ceil(total / pageSize);
      
      return {
        items,
        total,
        page,
        pageSize,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      };
    } catch (error) {
      logger.error(`分页查询${this.tableName}失败:`, { params, error: error.message });
      throw error;
    }
  }
  
  /**
   * 创建实体
   */
  async create(entity: T): Promise<T> {
    const row = this.entityToRow(entity);
    const columns = Object.keys(row).join(', ');
    const placeholders = Object.keys(row).map(() => '?').join(', ');
    const values = Object.values(row);
    
    try {
      const result = await DatabaseManager.query(
        `INSERT INTO ${this.tableName} (${columns}) VALUES (${placeholders})`,
        values
      );
      
      // 获取插入的ID（对于自增主键）
      const insertId = (result as any).insertId;
      if (insertId && typeof row[this.primaryKey] === 'undefined') {
        // 如果实体没有设置主键，使用数据库生成的值
        const updatedEntity = { ...entity, [this.primaryKey]: insertId };
        return updatedEntity;
      }
      
      return entity;
    } catch (error) {
      logger.error(`创建${this.tableName}失败:`, { entity, error: error.message });
      throw error;
    }
  }
  
  /**
   * 更新实体
   */
  async update(id: string | number, entity: Partial<T>): Promise<boolean> {
    const row = this.entityToRow(entity as T);
    delete row[this.primaryKey]; // 移除主键，不更新
    
    if (Object.keys(row).length === 0) {
      logger.warn(`更新${this.tableName}时没有提供任何字段`);
      return false;
    }
    
    const setClause = Object.keys(row)
      .map(key => `${key} = ?`)
      .join(', ');
    const values = [...Object.values(row), id];
    
    try {
      const result = await DatabaseManager.query(
        `UPDATE ${this.tableName} SET ${setClause} WHERE ${this.primaryKey} = ?`,
        values
      );
      
      const affectedRows = (result as any).affectedRows;
      return affectedRows > 0;
    } catch (error) {
      logger.error(`更新${this.tableName}失败:`, { id, entity, error: error.message });
      throw error;
    }
  }
  
  /**
   * 删除实体
   */
  async delete(id: string | number): Promise<boolean> {
    try {
      const result = await DatabaseManager.query(
        `DELETE FROM ${this.tableName} WHERE ${this.primaryKey} = ?`,
        [id]
      );
      
      const affectedRows = (result as any).affectedRows;
      return affectedRows > 0;
    } catch (error) {
      logger.error(`删除${this.tableName}失败:`, { id, error: error.message });
      throw error;
    }
  }
  
  /**
   * 根据条件查找
   */
  async findBy(conditions: Record<string, any>): Promise<T[]> {
    if (Object.keys(conditions).length === 0) {
      return this.findAll();
    }
    
    const whereClause = Object.keys(conditions)
      .map(key => `${key} = ?`)
      .join(' AND ');
    const values = Object.values(conditions);
    
    try {
      const rows = await DatabaseManager.query(
        `SELECT * FROM ${this.tableName} WHERE ${whereClause} ORDER BY ${this.primaryKey}`,
        values
      );
      
      return rows.map((row: any) => this.rowToEntity(row));
    } catch (error) {
      logger.error(`根据条件查找${this.tableName}失败:`, { conditions, error: error.message });
      throw error;
    }
  }
  
  /**
   * 查找单个实体（根据条件）
   */
  async findOneBy(conditions: Record<string, any>): Promise<T | null> {
    const results = await this.findBy(conditions);
    return results.length > 0 ? results[0] : null;
  }
  
  /**
   * 计数
   */
  async count(conditions?: Record<string, any>): Promise<number> {
    try {
      let sql = `SELECT COUNT(*) as count FROM ${this.tableName}`;
      let values: any[] = [];
      
      if (conditions && Object.keys(conditions).length > 0) {
        const whereClause = Object.keys(conditions)
          .map(key => `${key} = ?`)
          .join(' AND ');
        sql += ` WHERE ${whereClause}`;
        values = Object.values(conditions);
      }
      
      const result = await DatabaseManager.query(sql, values);
      return result[0].count;
    } catch (error) {
      logger.error(`计数${this.tableName}失败:`, { conditions, error: error.message });
      throw error;
    }
  }
  
  /**
   * 执行原始查询
   */
  async query(sql: string, params?: any[]): Promise<any[]> {
    try {
      return await DatabaseManager.query(sql, params);
    } catch (error) {
      logger.error(`执行原始查询失败:`, { sql, params, error: error.message });
      throw error;
    }
  }
}