/**
 * 邮件发送服务
 * 支持多发送渠道：公司SMTP服务器、SendGrid API等
 */

import nodemailer from 'nodemailer';
import sgMail from '@sendgrid/mail';
import { config } from '@/utils/config';

export interface EmailRecipient {
  name: string;
  email: string;
  type?: 'to' | 'cc' | 'bcc';
}

export interface EmailAttachment {
  filename: string;
  content?: Buffer | string;
  path?: string;
  contentType?: string;
}

export interface EmailOptions {
  from?: {
    name: string;
    email: string;
  };
  to: EmailRecipient[];
  subject: string;
  text: string;
  html?: string;
  attachments?: EmailAttachment[];
  replyTo?: string;
  priority?: 'high' | 'normal' | 'low';
  sendAt?: Date; // 定时发送
}

export interface EmailSendResult {
  success: boolean;
  messageId?: string;
  provider: 'smtp' | 'sendgrid' | 'simulated';
  sentAt: Date;
  recipientCount: number;
  error?: string;
  details?: any;
}

export interface EmailProvider {
  name: string;
  send(email: EmailOptions): Promise<EmailSendResult>;
  validate(): Promise<boolean>;
}

export class EmailService {
  private providers: EmailProvider[] = [];
  private defaultProvider: EmailProvider;
  private queue: Array<{ email: EmailOptions; resolve: Function; reject: Function }> = [];
  private processing = false;
  
  constructor() {
    // 初始化邮件提供商
    this.initializeProviders();
    
    // 设置默认提供商
    this.defaultProvider = this.providers[0] || this.createSimulatedProvider();
    
    // 启动队列处理
    this.startQueueProcessor();
  }

  /**
   * 初始化邮件提供商
   */
  private initializeProviders(): void {
    // 1. SendGrid提供商（如果配置了API密钥）
    if (config.email.sendgrid.apiKey) {
      const sendgridProvider = this.createSendGridProvider();
      this.providers.push(sendgridProvider);
      console.log('SendGrid邮件提供商已初始化');
    }
    
    // 2. 公司SMTP提供商（如果配置了SMTP服务器）
    if (config.email.companySmtp.host && config.email.companySmtp.user) {
      const smtpProvider = this.createSMTPProvider();
      this.providers.push(smtpProvider);
      console.log('公司SMTP邮件提供商已初始化');
    }
    
    // 3. 如果没有配置任何提供商，添加模拟提供商
    if (this.providers.length === 0) {
      const simulatedProvider = this.createSimulatedProvider();
      this.providers.push(simulatedProvider);
      console.log('模拟邮件提供商已初始化（仅用于测试）');
    }
  }

  /**
   * 创建SendGrid提供商
   */
  private createSendGridProvider(): EmailProvider {
    sgMail.setApiKey(config.email.sendgrid.apiKey);
    
    return {
      name: 'sendgrid',
      send: async (email: EmailOptions): Promise<EmailSendResult> => {
        try {
          console.log('使用SendGrid发送邮件...');
          
          const msg = {
            to: email.to.filter(r => r.type === 'to' || !r.type).map(r => ({
              name: r.name,
              email: r.email
            })),
            cc: email.to.filter(r => r.type === 'cc').map(r => ({
              name: r.name,
              email: r.email
            })),
            bcc: email.to.filter(r => r.type === 'bcc').map(r => ({
              name: r.name,
              email: r.email
            })),
            from: {
              name: email.from?.name || config.email.sendgrid.fromName,
              email: email.from?.email || config.email.sendgrid.fromEmail
            },
            replyTo: email.replyTo,
            subject: email.subject,
            text: email.text,
            html: email.html || this.convertTextToHtml(email.text),
            attachments: email.attachments?.map(att => ({
              content: att.content?.toString('base64'),
              filename: att.filename,
              type: att.contentType,
              disposition: 'attachment'
            })),
            sendAt: email.sendAt ? Math.floor(email.sendAt.getTime() / 1000) : undefined
          };
          
          const response = await sgMail.send(msg as any);
          
          console.log('SendGrid邮件发送成功');
          return {
            success: true,
            messageId: response[0]?.headers['x-message-id'] || `sg-${Date.now()}`,
            provider: 'sendgrid',
            sentAt: new Date(),
            recipientCount: email.to.length
          };
        } catch (error) {
          console.error('SendGrid邮件发送失败:', error);
          return {
            success: false,
            provider: 'sendgrid',
            sentAt: new Date(),
            recipientCount: email.to.length,
            error: error.message,
            details: error.response?.body
          };
        }
      },
      validate: async (): Promise<boolean> => {
        try {
          // 简单的验证：检查API密钥格式
          return config.email.sendgrid.apiKey.startsWith('SG.');
        } catch (error) {
          return false;
        }
      }
    };
  }

  /**
   * 创建SMTP提供商
   */
  private createSMTPProvider(): EmailProvider {
    const transporter = nodemailer.createTransport({
      host: config.email.companySmtp.host,
      port: config.email.companySmtp.port,
      secure: config.email.companySmtp.secure,
      auth: {
        user: config.email.companySmtp.user,
        pass: config.email.companySmtp.password
      },
      tls: {
        rejectUnauthorized: false // 仅用于测试，生产环境应为true
      }
    });
    
    return {
      name: 'smtp',
      send: async (email: EmailOptions): Promise<EmailSendResult> => {
        try {
          console.log('使用公司SMTP发送邮件...');
          
          const mailOptions = {
            from: `"${email.from?.name || '邮件润色助手'}" <${email.from?.email || config.email.companySmtp.user}>`,
            to: email.to.filter(r => r.type === 'to' || !r.type).map(r => 
              r.name ? `"${r.name}" <${r.email}>` : r.email
            ).join(', '),
            cc: email.to.filter(r => r.type === 'cc').map(r => 
              r.name ? `"${r.name}" <${r.email}>` : r.email
            ).join(', '),
            bcc: email.to.filter(r => r.type === 'bcc').map(r => 
              r.name ? `"${r.name}" <${r.email}>` : r.email
            ).join(', '),
            replyTo: email.replyTo,
            subject: email.subject,
            text: email.text,
            html: email.html || this.convertTextToHtml(email.text),
            attachments: email.attachments,
            priority: email.priority
          };
          
          const info = await transporter.sendMail(mailOptions);
          
          console.log('SMTP邮件发送成功:', info.messageId);
          return {
            success: true,
            messageId: info.messageId,
            provider: 'smtp',
            sentAt: new Date(),
            recipientCount: email.to.length
          };
        } catch (error) {
          console.error('SMTP邮件发送失败:', error);
          return {
            success: false,
            provider: 'smtp',
            sentAt: new Date(),
            recipientCount: email.to.length,
            error: error.message
          };
        }
      },
      validate: async (): Promise<boolean> => {
        try {
          await transporter.verify();
          console.log('SMTP连接验证成功');
          return true;
        } catch (error) {
          console.error('SMTP连接验证失败:', error);
          return false;
        }
      }
    };
  }

  /**
   * 创建模拟提供商（用于测试和降级）
   */
  private createSimulatedProvider(): EmailProvider {
    return {
      name: 'simulated',
      send: async (email: EmailOptions): Promise<EmailSendResult> => {
        console.log('使用模拟提供商发送邮件（仅记录，不实际发送）...');
        
        // 模拟发送延迟
        await new Promise(resolve => setTimeout(resolve, 500));
        
        console.log('模拟邮件发送:', {
          subject: email.subject,
          to: email.to.map(r => `${r.name}<${r.email}>`),
          textPreview: email.text.substring(0, 100) + '...'
        });
        
        return {
          success: true,
          messageId: `simulated-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          provider: 'simulated',
          sentAt: new Date(),
          recipientCount: email.to.length
        };
      },
      validate: async (): Promise<boolean> => {
        return true; // 模拟提供商总是可用
      }
    };
  }

  /**
   * 发送邮件（异步，加入队列）
   */
  async sendEmail(email: EmailOptions): Promise<EmailSendResult> {
    return new Promise((resolve, reject) => {
      // 加入队列
      this.queue.push({ email, resolve, reject });
      
      // 触发队列处理
      this.processQueue();
    });
  }

  /**
   * 发送邮件（同步，立即尝试）
   */
  async sendEmailImmediate(email: EmailOptions, providerName?: string): Promise<EmailSendResult> {
    try {
      let provider: EmailProvider;
      
      if (providerName) {
        provider = this.providers.find(p => p.name === providerName) || this.defaultProvider;
      } else {
        provider = this.defaultProvider;
      }
      
      console.log(`使用 ${provider.name} 提供商立即发送邮件...`);
      return await provider.send(email);
    } catch (error) {
      console.error('立即发送邮件失败:', error);
      return {
        success: false,
        provider: 'unknown',
        sentAt: new Date(),
        recipientCount: email.to.length,
        error: error.message
      };
    }
  }

  /**
   * 启动队列处理器
   */
  private startQueueProcessor(): void {
    setInterval(() => {
      this.processQueue();
    }, 1000); // 每秒检查一次队列
  }

  /**
   * 处理邮件队列
   */
  private async processQueue(): Promise<void> {
    if (this.processing || this.queue.length === 0) {
      return;
    }
    
    this.processing = true;
    
    try {
      // 处理队列中的邮件（一次处理一封）
      const item = this.queue.shift();
      if (!item) {
        this.processing = false;
        return;
      }
      
      const { email, resolve, reject } = item;
      
      try {
        // 尝试使用默认提供商发送
        const result = await this.defaultProvider.send(email);
        
        // 如果发送失败，尝试其他提供商
        if (!result.success && this.providers.length > 1) {
          console.log(`默认提供商 ${this.defaultProvider.name} 发送失败，尝试其他提供商...`);
          
          for (const provider of this.providers) {
            if (provider.name !== this.defaultProvider.name) {
              console.log(`尝试使用 ${provider.name} 提供商...`);
              const fallbackResult = await provider.send(email);
              
              if (fallbackResult.success) {
                console.log(`备用提供商 ${provider.name} 发送成功`);
                resolve(fallbackResult);
                break;
              }
            }
          }
          
          // 所有提供商都失败
          resolve(result);
        } else {
          resolve(result);
        }
      } catch (error) {
        console.error('队列邮件发送失败:', error);
        reject(error);
      }
    } finally {
      this.processing = false;
      
      // 继续处理队列中的下一封邮件
      setTimeout(() => this.processQueue(), 100);
    }
  }

  /**
   * 将纯文本转换为简单HTML
   */
  private convertTextToHtml(text: string): string {
    // 保留换行符
    let html = text.replace(/\n/g, '<br>');
    
    // 将URL转换为链接
    html = html.replace(
      /(https?:\/\/[^\s]+)/g,
      '<a href="$1" target="_blank">$1</a>'
    );
    
    // 简单包装
    return `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
        ${html}
      </div>
    `;
  }

  /**
   * 发送润色后的邮件
   */
  async sendPolishedEmail(
    polishedContent: string,
    recipients: EmailRecipient[],
    subject: string,
    originalContent?: string,
    options: {
      from?: { name: string; email: string };
      includeComparison?: boolean;
      sendAsHtml?: boolean;
    } = {}
  ): Promise<EmailSendResult> {
    const { from, includeComparison = false, sendAsHtml = true } = options;
    
    // 构建邮件内容
    let textContent = polishedContent;
    let htmlContent: string | undefined;
    
    if (includeComparison && originalContent) {
      textContent = this.createEmailWithComparison(originalContent, polishedContent, false);
      if (sendAsHtml) {
        htmlContent = this.createEmailWithComparison(originalContent, polishedContent, true);
      }
    } else if (sendAsHtml) {
      htmlContent = this.convertTextToHtml(polishedContent);
    }
    
    const emailOptions: EmailOptions = {
      from,
      to: recipients,
      subject,
      text: textContent,
      html: htmlContent,
      priority: 'normal'
    };
    
    return this.sendEmail(emailOptions);
  }

  /**
   * 创建包含对比的邮件内容
   */
  private createEmailWithComparison(
    original: string,
    polished: string,
    asHtml: boolean
  ): string {
    if (asHtml) {
      return `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
          <h3>邮件润色结果</h3>
          <p>以下是为您优化的邮件内容：</p>
          
          <div style="background: #f8f9fa; border-left: 4px solid #007bff; padding: 15px; margin: 20px 0;">
            <h4 style="margin-top: 0; color: #007bff;">润色后版本：</h4>
            <div>${this.convertTextToHtml(polished)}</div>
          </div>
          
          <details style="margin-top: 20px;">
            <summary style="cursor: pointer; color: #6c757d;">查看原始版本（对比）</summary>
            <div style="background: #f8f9fa; padding: 15px; margin-top: 10px;">
              <h4 style="margin-top: 0; color: #6c757d;">原始版本：</h4>
              <div style="color: #6c757d;">${this.convertTextToHtml(original)}</div>
            </div>
          </details>
          
          <div style="margin-top: 20px; padding: 15px; background: #e7f5ff; border-radius: 5px;">
            <p><strong>温馨提示：</strong>此邮件由AI邮件润色助手优化生成，已根据商务沟通场景调整语气和格式。</p>
          </div>
        </div>
      `;
    } else {
      return `
邮件润色结果：

以下是为您优化的邮件内容：

【润色后版本】
${polished}

【原始版本（对比）】
${original}

温馨提示：此邮件由AI邮件润色助手优化生成，已根据商务沟通场景调整语气和格式。
      `;
    }
  }

  /**
   * 验证邮件提供商
   */
  async validateProviders(): Promise<Array<{ name: string; valid: boolean; error?: string }>> {
    const results = [];
    
    for (const provider of this.providers) {
      try {
        const valid = await provider.validate();
        results.push({
          name: provider.name,
          valid
        });
      } catch (error) {
        results.push({
          name: provider.name,
          valid: false,
          error: error.message
        });
      }
    }
    
    return results;
  }

  /**
   * 获取队列状态
   */
  getQueueStatus(): {
    queueLength: number;
    processing: boolean;
    providers: Array<{ name: string; type: string }>;
  } {
    return {
      queueLength: this.queue.length,
      processing: this.processing,
      providers: this.providers.map(p => ({
        name: p.name,
        type: p.name === 'simulated' ? 'simulated' : 'real'
      }))
    };
  }

  /**
   * 获取服务状态
   */
  getStatus(): {
    providersAvailable: number;
    defaultProvider: string;
    queueStatus: {
      length: number;
      processing: boolean;
    };
  } {
    return {
      providersAvailable: this.providers.filter(p => p.name !== 'simulated').length,
      defaultProvider: this.defaultProvider.name,
      queueStatus: {
        length: this.queue.length,
        processing: this.processing
      }
    };
  }
}