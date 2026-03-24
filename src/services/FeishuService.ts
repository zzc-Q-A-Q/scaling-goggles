/**
 * 飞书服务集成
 * 实现飞书OAuth认证、用户信息获取、消息推送等功能
 */

import axios, { AxiosInstance } from 'axios';
import { config } from '@/utils/config';

export interface FeishuUserInfo {
  user_id: string;
  union_id?: string;
  open_id?: string;
  name: string;
  en_name?: string;
  email: string;
  mobile?: string;
  avatar_url?: string;
  avatar_thumb?: string;
  avatar_middle?: string;
  avatar_big?: string;
  department_ids?: string[];
  status?: {
    is_frozen: boolean;
    is_resigned: boolean;
    is_activated: boolean;
  };
}

export interface FeishuAuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

export interface FeishuMessageRequest {
  receive_id: string;
  content: string;
  msg_type: 'text' | 'post' | 'image' | 'file' | 'audio' | 'media' | 'sticker' | 'interactive';
  uuid?: string;
}

export interface FeishuMessageResponse {
  message_id: string;
  root_id?: string;
  parent_id?: string;
  msg_type: string;
  create_time: string;
  update_time?: string;
  deleted?: boolean;
  chat_id?: string;
  sender: {
    id: string;
    id_type: string;
    sender_type: string;
  };
  body: {
    content: string;
  };
}

export interface FeishuDepartment {
  department_id: string;
  name: string;
  parent_department_id: string;
  leader_user_id?: string;
  member_count?: number;
  status?: {
    is_deleted: boolean;
  };
}

export interface FeishuEmailRecord {
  id: string;
  subject: string;
  from: {
    name: string;
    email: string;
  };
  to: Array<{
    name: string;
    email: string;
  }>;
  cc?: Array<{
    name: string;
    email: string;
  }>;
  bcc?: Array<{
    name: string;
    email: string;
  }>;
  content: string;
  html_content?: string;
  sent_at: string;
  received_at?: string;
  read?: boolean;
  labels?: string[];
}

export class FeishuService {
  private appId: string;
  private appSecret: string;
  private redirectUri: string;
  private axiosInstance: AxiosInstance;
  private accessToken?: string;
  private tokenExpiresAt?: number;

  constructor() {
    this.appId = config.feishu.appId;
    this.appSecret = config.feishu.appSecret;
    this.redirectUri = config.feishu.redirectUri;

    if (!this.appId || !this.appSecret) {
      throw new Error('飞书应用ID和密钥未配置');
    }

    this.axiosInstance = axios.create({
      baseURL: 'https://open.feishu.cn/open-apis',
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      }
    });

    // 添加请求拦截器，自动添加访问令牌
    this.axiosInstance.interceptors.request.use(
      async (request) => {
        if (!request.url?.includes('/auth/v3/app_access_token') &&
            !request.url?.includes('/auth/v3/tenant_access_token')) {
          const token = await this.getAccessToken();
          request.headers.Authorization = `Bearer ${token}`;
        }
        return request;
      },
      (error) => Promise.reject(error)
    );
  }

  /**
   * 获取应用访问令牌
   */
  private async getAppAccessToken(): Promise<string> {
    try {
      const response = await this.axiosInstance.post('/auth/v3/app_access_token', {
        app_id: this.appId,
        app_secret: this.appSecret
      });

      const { app_access_token, expire } = response.data;
      this.accessToken = app_access_token;
      this.tokenExpiresAt = Date.now() + expire * 1000;

      console.log('飞书应用访问令牌获取成功');
      return app_access_token;
    } catch (error) {
      console.error('获取飞书应用访问令牌失败:', error.response?.data || error.message);
      throw new Error(`获取飞书应用访问令牌失败: ${error.message}`);
    }
  }

  /**
   * 获取租户访问令牌（推荐）
   */
  private async getTenantAccessToken(): Promise<string> {
    try {
      const response = await this.axiosInstance.post('/auth/v3/tenant_access_token', {
        app_id: this.appId,
        app_secret: this.appSecret
      });

      const { tenant_access_token, expire } = response.data;
      this.accessToken = tenant_access_token;
      this.tokenExpiresAt = Date.now() + expire * 1000;

      console.log('飞书租户访问令牌获取成功');
      return tenant_access_token;
    } catch (error) {
      console.error('获取飞书租户访问令牌失败:', error.response?.data || error.message);
      throw new Error(`获取飞书租户访问令牌失败: ${error.message}`);
    }
  }

  /**
   * 获取访问令牌（带缓存和刷新）
   */
  async getAccessToken(): Promise<string> {
    // 如果令牌有效且未过期，直接返回
    if (this.accessToken && this.tokenExpiresAt && this.tokenExpiresAt > Date.now() + 60000) {
      return this.accessToken;
    }

    // 获取新的令牌
    return this.getTenantAccessToken();
  }

  /**
   * 生成OAuth授权URL
   */
  generateOAuthUrl(state?: string): string {
    const params = new URLSearchParams({
      app_id: this.appId,
      redirect_uri: this.redirectUri,
      state: state || 'email_polishing'
    });

    return `https://open.feishu.cn/open-apis/authen/v1/authorize?${params.toString()}`;
  }

  /**
   * 处理OAuth回调，获取用户访问令牌
   */
  async handleOAuthCallback(code: string): Promise<FeishuAuthResponse> {
    try {
      const response = await this.axiosInstance.post('/authen/v1/access_token', {
        grant_type: 'authorization_code',
        code
      });

      return response.data.data;
    } catch (error) {
      console.error('OAuth回调处理失败:', error.response?.data || error.message);
      throw new Error(`OAuth回调处理失败: ${error.message}`);
    }
  }

  /**
   * 获取用户信息
   */
  async getUserInfo(userAccessToken: string): Promise<FeishuUserInfo> {
    try {
      const response = await axios.get(
        'https://open.feishu.cn/open-apis/authen/v1/user_info',
        {
          headers: {
            Authorization: `Bearer ${userAccessToken}`
          }
        }
      );

      return response.data.data;
    } catch (error) {
      console.error('获取用户信息失败:', error.response?.data || error.message);
      throw new Error(`获取用户信息失败: ${error.message}`);
    }
  }

  /**
   * 获取用户详细信息（需要应用访问令牌）
   */
  async getUserDetail(userId: string): Promise<FeishuUserInfo> {
    try {
      const response = await this.axiosInstance.get(`/contact/v3/users/${userId}`);

      return response.data.data.user;
    } catch (error) {
      console.error('获取用户详情失败:', error.response?.data || error.message);
      throw new Error(`获取用户详情失败: ${error.message}`);
    }
  }

  /**
   * 发送消息
   */
  async sendMessage(request: FeishuMessageRequest): Promise<FeishuMessageResponse> {
    try {
      const response = await this.axiosInstance.post('/im/v1/messages', request, {
        params: {
          receive_id_type: 'open_id' // 或 'user_id', 'email', 'chat_id'
        }
      });

      return response.data.data;
    } catch (error) {
      console.error('发送消息失败:', error.response?.data || error.message);
      throw new Error(`发送消息失败: ${error.message}`);
    }
  }

  /**
   * 发送邮件润色结果通知
   */
  async sendPolishResultNotification(
    userId: string,
    polishResult: any,
    emailSubject?: string
  ): Promise<FeishuMessageResponse> {
    const content = this.createPolishResultMessage(polishResult, emailSubject);

    const request: FeishuMessageRequest = {
      receive_id: userId,
      msg_type: 'interactive',
      content: JSON.stringify(content)
    };

    return this.sendMessage(request);
  }

  /**
   * 创建润色结果消息卡片
   */
  private createPolishResultMessage(polishResult: any, emailSubject?: string): any {
    const improvements = polishResult.analysis?.improvements || [];
    const timeSaved = polishResult.polishTime ? `${polishResult.polishTime}ms` : 'N/A';

    return {
      config: {
        wide_screen_mode: true
      },
      header: {
        title: {
          tag: 'plain_text',
          content: '📧 邮件润色完成'
        },
        template: 'green'
      },
      elements: [
        {
          tag: 'div',
          text: {
            tag: 'lark_md',
            content: `**邮件主题**: ${emailSubject || '未指定'}`
          }
        },
        {
          tag: 'div',
          text: {
            tag: 'lark_md',
            content: `**润色耗时**: ${timeSaved}`
          }
        },
        {
          tag: 'div',
          text: {
            tag: 'lark_md',
            content: `**主要改进**: ${improvements.join('、')}`
          }
        },
        {
          tag: 'div',
          text: {
            tag: 'lark_md',
            content: `**润色效果**: 邮件语气更专业，格式更规范`
          }
        },
        {
          tag: 'hr'
        },
        {
          tag: 'div',
          text: {
            tag: 'lark_md',
            content: '**润色预览**:'
          }
        },
        {
          tag: 'note',
          elements: [
            {
              tag: 'plain_text',
              content: polishResult.polishedContent?.substring(0, 200) + '...'
            }
          ]
        },
        {
          tag: 'action',
          actions: [
            {
              tag: 'button',
              text: {
                tag: 'plain_text',
                content: '查看完整结果'
              },
              type: 'primary',
              url: `#` // 这里应该替换为实际查看URL
            },
            {
              tag: 'button',
              text: {
                tag: 'plain_text',
                content: '再次润色'
              },
              type: 'default',
              url: `#` // 这里应该替换为实际再次润色URL
            }
          ]
        }
      ]
    };
  }

  /**
   * 获取用户邮件历史（需要用户授权）
   * 注意：飞书邮件API需要企业版权限，这里提供模拟实现
   */
  async getUserEmailHistory(
    userAccessToken: string,
    options: {
      limit?: number;
      startDate?: string;
      endDate?: string;
    } = {}
  ): Promise<FeishuEmailRecord[]> {
    const { limit = 20, startDate, endDate } = options;

    try {
      // 注意：飞书开放平台当前可能不提供直接的邮件API
      // 这里使用模拟数据或通过其他方式获取
      // 实际项目中可能需要使用飞书邮箱的Webhook或IMAP协议
      
      console.log('获取用户邮件历史（模拟）');
      
      // 模拟返回数据
      const mockEmails: FeishuEmailRecord[] = [
        {
          id: 'email_001',
          subject: '关于项目进度的汇报',
          from: { name: '张三', email: 'zhangsan@company.com' },
          to: [{ name: '李四', email: 'lisi@company.com' }],
          content: '李四，项目进展顺利，预计下周完成第一阶段...',
          sent_at: new Date(Date.now() - 86400000).toISOString(), // 1天前
          read: true
        },
        {
          id: 'email_002',
          subject: '会议邀请：技术方案讨论',
          from: { name: '王五', email: 'wangwu@company.com' },
          to: [{ name: '张三', email: 'zhangsan@company.com' }],
          content: '邀请您参加明天的技术方案讨论会...',
          sent_at: new Date(Date.now() - 172800000).toISOString(), // 2天前
          read: true
        }
      ];

      return mockEmails.slice(0, limit);
    } catch (error) {
      console.error('获取用户邮件历史失败:', error);
      // 返回空数组而不是抛出错误，避免影响主流程
      return [];
    }
  }

  /**
   * 获取用户所在部门
   */
  async getUserDepartments(userId: string): Promise<FeishuDepartment[]> {
    try {
      const response = await this.axiosInstance.get(`/contact/v3/users/${userId}`);

      const departmentIds = response.data.data.user.department_ids || [];
      const departments: FeishuDepartment[] = [];

      for (const deptId of departmentIds) {
        const deptResponse = await this.axiosInstance.get(`/contact/v3/departments/${deptId}`);
        departments.push(deptResponse.data.data.department);
      }

      return departments;
    } catch (error) {
      console.error('获取用户部门失败:', error.response?.data || error.message);
      return [];
    }
  }

  /**
   * 搜索联系人
   */
  async searchContacts(
    query: string,
    options: {
      limit?: number;
      searchFields?: ('name' | 'email' | 'mobile')[];
    } = {}
  ): Promise<FeishuUserInfo[]> {
    const { limit = 10, searchFields = ['name', 'email'] } = options;

    try {
      // 飞书搜索用户API
      const response = await this.axiosInstance.post('/contact/v3/users/search', {
        query,
        search_fields: searchFields,
        page_size: limit
      });

      return response.data.data.users || [];
    } catch (error) {
      console.error('搜索联系人失败:', error.response?.data || error.message);
      return [];
    }
  }

  /**
   * 验证服务状态
   */
  async validate(): Promise<boolean> {
    try {
      await this.getAccessToken();
      return true;
    } catch (error) {
      console.error('飞书服务验证失败:', error);
      return false;
    }
  }

  /**
   * 获取服务状态信息
   */
  getStatus(): {
    appId: string;
    tokenAvailable: boolean;
    tokenExpiresAt?: number;
    redirectUri: string;
  } {
    return {
      appId: this.appId,
      tokenAvailable: !!this.accessToken && (this.tokenExpiresAt || 0) > Date.now(),
      tokenExpiresAt: this.tokenExpiresAt,
      redirectUri: this.redirectUri
    };
  }
}