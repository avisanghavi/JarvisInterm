import { logger } from './pino';

export interface TimingResult<T> {
  result: T;
  duration: number;
  label: string;
}

export interface PerformanceMetrics {
  parse_intent: number[];
  generate_mcp: number[];
  first_click: number[];
  step_execution: number[];
  repair_attempt: number[];
  total_execution: number[];
}

class PerformanceBudget {
  private metrics: PerformanceMetrics = {
    parse_intent: [],
    generate_mcp: [],
    first_click: [],
    step_execution: [],
    repair_attempt: [],
    total_execution: []
  };
  
  private budgets = {
    parse_intent: 500,    // 500ms max for intent parsing
    generate_mcp: 200,    // 200ms max for MCP generation
    first_click: 1000,    // 1s max for first interaction
    step_execution: 1500, // 1.5s max per step
    repair_attempt: 3000, // 3s max for repair
    total_execution: 8000 // 8s max total (P95 target: 5s with repair, 3s without)
  };

  record(stage: keyof PerformanceMetrics, duration: number) {
    this.metrics[stage].push(duration);
    
    // Check budget violation
    const budget = this.budgets[stage];
    if (duration > budget) {
      logger.warn({
        stage,
        duration,
        budget,
        violation: duration - budget
      }, '⏱️ Performance budget exceeded');
    } else {
      logger.debug({
        stage,
        duration,
        budget,
        remaining: budget - duration
      }, '⏱️ Performance within budget');
    }
  }

  getStats(stage: keyof PerformanceMetrics) {
    const values = this.metrics[stage];
    if (values.length === 0) return null;
    
    const sorted = [...values].sort((a, b) => a - b);
    return {
      count: values.length,
      min: Math.min(...values),
      max: Math.max(...values),
      avg: values.reduce((a, b) => a + b, 0) / values.length,
      p50: sorted[Math.floor(sorted.length * 0.5)] || 0,
      p95: sorted[Math.floor(sorted.length * 0.95)] || 0,
      p99: sorted[Math.floor(sorted.length * 0.99)] || 0,
      budget: this.budgets[stage],
      violations: values.filter(v => v > this.budgets[stage]).length
    };
  }

  getAllStats() {
    const stats: Record<string, any> = {};
    for (const stage of Object.keys(this.metrics) as Array<keyof PerformanceMetrics>) {
      stats[stage] = this.getStats(stage);
    }
    return stats;
  }

  reset() {
    for (const stage of Object.keys(this.metrics) as Array<keyof PerformanceMetrics>) {
      this.metrics[stage] = [];
    }
  }

  checkBudgets(): { passed: boolean; violations: string[] } {
    const violations: string[] = [];
    
    for (const stage of Object.keys(this.metrics) as Array<keyof PerformanceMetrics>) {
      const stats = this.getStats(stage);
      if (stats && stats.violations > 0) {
        violations.push(`${stage}: ${stats.violations}/${stats.count} exceeded ${stats.budget}ms`);
      }
    }
    
    return {
      passed: violations.length === 0,
      violations
    };
  }
}

// Global performance budget instance
const perfBudget = new PerformanceBudget();

export function timed<T>(label: string, fn: () => Promise<T>): Promise<TimingResult<T>> {
  const t0 = performance.now();
  return fn().then((result) => {
    const duration = performance.now() - t0;
    
    // Record in performance budget if it matches a known stage
    if (label in perfBudget.getAllStats()) {
      perfBudget.record(label as keyof PerformanceMetrics, duration);
    }
    
    return { result, duration, label };
  });
}

export function timedSync<T>(label: string, fn: () => T): TimingResult<T> {
  const t0 = performance.now();
  const result = fn();
  const duration = performance.now() - t0;
  
  // Record in performance budget if it matches a known stage
  if (label in perfBudget.getAllStats()) {
    perfBudget.record(label as keyof PerformanceMetrics, duration);
  }
  
  return { result, duration, label };
}

export function recordTiming(stage: keyof PerformanceMetrics, duration: number) {
  perfBudget.record(stage, duration);
}

export function getPerformanceStats() {
  return perfBudget.getAllStats();
}

export function checkPerformanceBudgets() {
  return perfBudget.checkBudgets();
}

export function resetPerformanceMetrics() {
  perfBudget.reset();
} 