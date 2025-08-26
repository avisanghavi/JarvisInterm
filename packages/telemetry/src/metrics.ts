import { pushMetric } from "@graph/telemetry";
import { getPerformanceStats } from "@common/timing";
import fs from 'node:fs';
import path from 'node:path';

export function record(name: string, value: number, labels?: Record<string, string>) {
  pushMetric({ name, value, labels });
}

export function recordPerformanceMetrics(runId: string) {
  const stats = getPerformanceStats();
  
  // Record P50, P95 for each stage
  for (const [stage, stageStats] of Object.entries(stats)) {
    if (stageStats) {
      record(`${stage}_p50`, stageStats.p50, { run_id: runId });
      record(`${stage}_p95`, stageStats.p95, { run_id: runId });
      record(`${stage}_violations`, stageStats.violations, { run_id: runId });
    }
  }
}

export function exportMetricsReport(runId: string): string {
  const stats = getPerformanceStats();
  const reportPath = path.join(process.cwd(), 'var', 'runs', runId, 'report.json');
  
  const report = {
    run_id: runId,
    timestamp: new Date().toISOString(),
    performance: stats,
    summary: {
      total_p95: stats.total_execution?.p95 || 0,
      budget_violations: Object.entries(stats)
        .filter(([_, stat]) => stat && stat.violations > 0)
        .map(([stage, stat]) => ({
          stage,
          violations: stat!.violations,
          total: stat!.count
        }))
    }
  };
  
  // Ensure directory exists
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  
  // Write report
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');
  
  return reportPath;
} 