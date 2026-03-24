/**
 * 测试工具和辅助函数
 */

import { EmailScenario } from '@/types';

/**
 * 生成测试邮件内容
 */
export function generateTestEmail(
  scenario: EmailScenario,
  complexity: 'simple' | 'medium' | 'complex' = 'medium'
): string {
  const templates = {
    [EmailScenario.FORMAL_BUSINESS]: {
      simple: '王经理，我们需要数据和报价。',
      medium: '王经理，关于项目合作，我们需要相关数据和初步报价，请在下周五前提供。',
      complex: '尊敬的王经理：关于我们之前讨论的Q3项目合作方案，我方已完成初步规划。为推进下一步工作，恳请贵司提供过去三年的相关业务数据、市场分析报告及初步报价方案。期待您的回复。'
    },
    [EmailScenario.INTERNAL_COLLABORATION]: {
      simple: '小李，周报数据还没发我。',
      medium: '小李，周报的数据还没给我，明天就要交了，麻烦今天下班前发一下。',
      complex: '小李你好，关于本周的部门周报，我需要你负责模块的数据统计部分。截止时间是明天上午10点，请务必在今天下班前发给我汇总。如果有问题随时沟通。'
    },
    [EmailScenario.UPWARD_REPORTING]: {
      simple: '领导，项目需要延期。',
      medium: '领导，项目遇到技术难题，需要额外两周时间，预算也要增加10%。',
      complex: '尊敬的张总：关于XX项目，目前遇到关键技术难题，经过团队评估，需要额外两周时间进行攻关，同时预算需增加约10%。详细分析和方案见附件，请审阅批示。'
    },
    [EmailScenario.EXTERNAL_INVITATION]: {
      simple: '王老师，邀请您参加分享会。',
      medium: '王老师，我们有个技术分享会，想邀请您作为嘉宾，讲讲AI应用实践。',
      complex: '尊敬的王教授：诚挚邀请您作为嘉宾出席我司举办的技术创新分享会，主题为"AI在实际业务中的应用实践"。时间：下周五下午2点，地点：公司会议室。期待您的光临！'
    },
    [EmailScenario.APOLOGY_EXPLANATION]: {
      simple: '抱歉，系统出问题了。',
      medium: '非常抱歉，系统出现技术故障，导致服务中断，我们正在紧急修复。',
      complex: '尊敬的用户：对于今日系统故障导致的服务中断，我们深表歉意。技术团队已定位问题并正在紧急修复，预计2小时内恢复。我们将提供补偿方案，详情稍后通知。'
    },
    [EmailScenario.FOLLOW_UP_REMINDER]: {
      simple: '合同还没签，请尽快。',
      medium: '关于合作协议，还没收到您的签署版本，请尽快处理。',
      complex: '尊敬的李总：关于我们上周沟通的合作协议，尚未收到您的签署版本。为推进项目启动，恳请在本周三前完成签署。如有疑问请随时联系。'
    }
  };

  return templates[scenario][complexity];
}

/**
 * 模拟收件人
 */
export function createMockRecipients(count: number = 1): Array<{ name: string; email: string }> {
  const recipients = [];
  for (let i = 1; i <= count; i++) {
    recipients.push({
      name: `测试用户${i}`,
      email: `test${i}@company.com`
    });
  }
  return recipients;
}

/**
 * 测量函数执行时间
 */
export async function measureExecutionTime<T>(
  fn: () => Promise<T>,
  description: string = '操作'
): Promise<{ result: T; time: number }> {
  const startTime = Date.now();
  const result = await fn();
  const endTime = Date.now();
  const time = endTime - startTime;
  
  console.log(`${description}耗时: ${time}ms`);
  return { result, time };
}

/**
 * 计算耗时节省比例
 */
export function calculateTimeSavings(
  manualTime: number,
  aiTime: number
): { savedTime: number; percentage: number } {
  const savedTime = manualTime - aiTime;
  const percentage = (savedTime / manualTime) * 100;
  
  return {
    savedTime,
    percentage
  };
}

/**
 * 评估润色质量（简单规则）
 */
export function evaluatePolishQuality(
  original: string,
  polished: string
): { score: number; improvements: string[] } {
  let score = 0.5; // 基础分
  const improvements: string[] = [];
  
  // 长度变化评分（适度增加为佳）
  const lengthChange = polished.length - original.length;
  if (lengthChange > 50 && lengthChange < 300) {
    score += 0.2;
    improvements.push('内容更加丰富完整');
  } else if (lengthChange <= 50 && lengthChange >= -50) {
    score += 0.1;
    improvements.push('保持适当篇幅');
  }
  
  // 检查格式元素
  const hasGreeting = /(尊敬|亲爱的|您好|你好)/.test(polished);
  const hasClosing = /(谢谢|感谢|此致|敬礼|祝好)/.test(polished);
  
  if (hasGreeting && hasClosing) {
    score += 0.2;
    improvements.push('格式完整（有问候和落款）');
  } else if (hasGreeting || hasClosing) {
    score += 0.1;
    improvements.push('包含基本格式元素');
  }
  
  // 检查专业词汇
  const professionalWords = ['恳请', '事宜', '方案', '沟通', '合作', '期待'];
  const professionalCount = professionalWords.filter(word => 
    polished.includes(word)
  ).length;
  
  if (professionalCount >= 2) {
    score += 0.1;
    improvements.push('使用专业商务词汇');
  }
  
  // 确保分数在0-1之间
  score = Math.max(0, Math.min(1, score));
  
  return { score, improvements };
}

/**
 * 模拟人工撰写时间（基于内容复杂度）
 */
export function estimateManualWritingTime(content: string): number {
  const words = content.split(/\s+/).length;
  // 假设人工撰写速度：10字/分钟，打磨时间：5字/分钟
  const writingTime = (words / 10) * 60 * 1000; // 转换为毫秒
  const polishingTime = (words / 5) * 60 * 1000;
  
  return writingTime + polishingTime;
}

/**
 * 创建测试配置
 */
export function createTestConfig() {
  return {
    aiService: {
      apiKey: 'test-key',
      apiBaseUrl: 'https://api.opencode.ai/v1',
      model: 'gpt-4'
    },
    testUser: {
      id: 'test_user_001',
      email: 'test@company.com',
      name: '测试用户'
    },
    scenarios: Object.values(EmailScenario),
    sampleSize: {
      perScenario: 3,
      total: 18
    }
  };
}

/**
 * 生成测试报告
 */
export function generateTestReport(results: any[]): {
  summary: {
    totalTests: number;
    passed: number;
    failed: number;
    averageTime: number;
    timeSavings: {
      min: number;
      max: number;
      avg: number;
    };
    qualityScores: {
      min: number;
      max: number;
      avg: number;
    };
  };
  byScenario: Record<string, any>;
} {
  const passed = results.filter(r => r.success).length;
  const failed = results.length - passed;
  
  const times = results.map(r => r.time || 0).filter(t => t > 0);
  const avgTime = times.length > 0 ? times.reduce((a, b) => a + b) / times.length : 0;
  
  const timeSavings = results
    .filter(r => r.manualTime && r.aiTime)
    .map(r => calculateTimeSavings(r.manualTime, r.aiTime));
  
  const qualityScores = results
    .filter(r => r.qualityScore !== undefined)
    .map(r => r.qualityScore);
  
  // 按场景分组
  const byScenario: Record<string, any> = {};
  results.forEach(result => {
    const scenario = result.scenario || 'unknown';
    if (!byScenario[scenario]) {
      byScenario[scenario] = [];
    }
    byScenario[scenario].push(result);
  });
  
  return {
    summary: {
      totalTests: results.length,
      passed,
      failed,
      averageTime: avgTime,
      timeSavings: {
        min: timeSavings.length > 0 ? Math.min(...timeSavings.map(t => t.percentage)) : 0,
        max: timeSavings.length > 0 ? Math.max(...timeSavings.map(t => t.percentage)) : 0,
        avg: timeSavings.length > 0 ? timeSavings.reduce((a, b) => a + b.percentage, 0) / timeSavings.length : 0
      },
      qualityScores: {
        min: qualityScores.length > 0 ? Math.min(...qualityScores) : 0,
        max: qualityScores.length > 0 ? Math.max(...qualityScores) : 0,
        avg: qualityScores.length > 0 ? qualityScores.reduce((a, b) => a + b, 0) / qualityScores.length : 0
      }
    },
    byScenario
  };
}