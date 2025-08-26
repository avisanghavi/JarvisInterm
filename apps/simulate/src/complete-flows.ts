import fs from 'node:fs';
import path from 'node:path';
import { runMCP } from '@executor/run-mcp';
import { recordTiming, getPerformanceStats, checkPerformanceBudgets } from '@common/timing';
import { exportMetricsReport } from '@telemetry/metrics';
import { logger } from '@common/pino';
import type { MCP } from '@common/types';

interface FlowTestResult {
  flowName: string;
  mcpId: string;
  success: boolean;
  duration: number;
  error?: string;
  performanceStats?: any;
  attemptNumber: number;
}

class CompleteFlowTester {
  private results: FlowTestResult[] = [];
  
  async loadMCP(mcpPath: string): Promise<MCP> {
    const content = fs.readFileSync(mcpPath, 'utf-8');
    return JSON.parse(content);
  }
  
  async runFlow(mcpPath: string, flowName: string, maxAttempts = 10): Promise<FlowTestResult[]> {
    const mcp = await this.loadMCP(mcpPath);
    const flowResults: FlowTestResult[] = [];
    
    logger.info({ flowName, mcpId: mcp.id, maxAttempts }, 'Starting flow testing');
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      logger.info({ attempt, maxAttempts, flowName }, 'Running flow attempt');
      
      const startTime = performance.now();
      
      try {
        // Reset performance metrics for this run
        const { resetPerformanceMetrics } = await import('@common/timing');
        resetPerformanceMetrics();
        
        // Run the MCP
        const result = await runMCP(mcp, { browserEndpoint: undefined });
        const duration = performance.now() - startTime;
        
        // Record total execution time
        recordTiming('total_execution', duration);
        
        // Get performance stats
        const perfStats = getPerformanceStats();
        const budgetCheck = checkPerformanceBudgets();
        
        const flowResult: FlowTestResult = {
          flowName,
          mcpId: mcp.id,
          success: result.status === 'ok',
          duration,
          error: result.status === 'failed' ? result.details : undefined,
          performanceStats: perfStats,
          attemptNumber: attempt
        };
        
        flowResults.push(flowResult);
        this.results.push(flowResult);
        
        if (result.status === 'ok') {
          logger.info({
            flowName,
            attempt,
            duration,
            budgetCheck
          }, '✅ Flow attempt succeeded');
        } else {
          logger.warn({
            flowName,
            attempt,
            duration,
            error: result.details,
            budgetCheck
          }, '❌ Flow attempt failed');
        }
        
        // Export metrics for this run
        const runId = `${flowName}_${attempt}_${Date.now()}`;
        exportMetricsReport(runId);
        
        // Wait between attempts
        if (attempt < maxAttempts) {
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
        
      } catch (error) {
        const duration = performance.now() - startTime;
        const flowResult: FlowTestResult = {
          flowName,
          mcpId: mcp.id,
          success: false,
          duration,
          error: error instanceof Error ? error.message : String(error),
          attemptNumber: attempt
        };
        
        flowResults.push(flowResult);
        this.results.push(flowResult);
        
        logger.error({
          flowName,
          attempt,
          duration,
          error
        }, '💥 Flow attempt crashed');
      }
    }
    
    return flowResults;
  }
  
  async runCompleteFlows() {
    const flows = [
      {
        name: 'Gmail Draft',
        path: path.join(process.cwd(), 'examples/mcps/gmail_draft_complete.json')
      },
      {
        name: 'HubSpot Create List',
        path: path.join(process.cwd(), 'examples/mcps/hubspot_list_complete.json')
      }
    ];
    
    for (const flow of flows) {
      if (fs.existsSync(flow.path)) {
        await this.runFlow(flow.path, flow.name);
      } else {
        logger.warn({ path: flow.path }, 'Flow MCP file not found');
      }
    }
  }
  
  generateReport(): string {
    let report = '# 🎯 Complete Flow Test Report\n\n';
    
    // Group results by flow name
    const byFlow = this.results.reduce((acc, result) => {
      if (!acc[result.flowName]) acc[result.flowName] = [];
      acc[result.flowName].push(result);
      return acc;
    }, {} as Record<string, FlowTestResult[]>);
    
    for (const [flowName, results] of Object.entries(byFlow)) {
      const successes = results.filter(r => r.success).length;
      const total = results.length;
      const successRate = total > 0 ? (successes / total) * 100 : 0;
      
      report += `## ${flowName}\n`;
      report += `**Success Rate:** ${successes}/${total} (${successRate.toFixed(1)}%)\n\n`;
      
      if (successes > 0) {
        const successfulRuns = results.filter(r => r.success);
        const avgDuration = successfulRuns.reduce((sum, r) => sum + r.duration, 0) / successfulRuns.length;
        const durations = successfulRuns.map(r => r.duration).sort((a, b) => a - b);
        const p95 = durations[Math.floor(durations.length * 0.95)] || 0;
        
        report += `**Performance:**\n`;
        report += `- Average: ${avgDuration.toFixed(0)}ms\n`;
        report += `- P95: ${p95.toFixed(0)}ms\n`;
        report += `- Target: <3000ms simple, <5000ms with repair\n\n`;
        
        const withinBudget = p95 < 5000;
        report += withinBudget ? '✅ Within performance budget\n\n' : '⚠️ Exceeds performance budget\n\n';
      }
      
      if (successes < total) {
        report += `**Failures:**\n`;
        const failures = results.filter(r => !r.success);
        failures.forEach(failure => {
          report += `- Attempt ${failure.attemptNumber}: ${failure.error}\n`;
        });
        report += `\n`;
      }
    }
    
    // Overall summary
    const totalSuccesses = this.results.filter(r => r.success).length;
    const totalRuns = this.results.length;
    const overallRate = totalRuns > 0 ? (totalSuccesses / totalRuns) * 100 : 0;
    
    report += `## Overall Summary\n`;
    report += `- **Total Success Rate:** ${totalSuccesses}/${totalRuns} (${overallRate.toFixed(1)}%)\n`;
    report += `- **Target:** 100% success rate for production readiness\n`;
    
    if (overallRate >= 90) {
      report += `- **Status:** ✅ Production Ready\n`;
    } else if (overallRate >= 75) {
      report += `- **Status:** ⚠️ Needs Improvement\n`;
    } else {
      report += `- **Status:** ❌ Not Ready\n`;
    }
    
    return report;
  }
  
  async runMutatedFlows() {
    logger.info('🧪 Running flows against mutated fixtures');
    
    // This would run the flows against mutated versions of the target pages
    // to test selector resilience in real scenarios
    
    // For now, just run against local fixtures with mutations
    const mutatedFlows = [
      {
        name: 'Gmail Draft (Mutated)',
        path: path.join(process.cwd(), 'examples/mcps/gmail_draft.json') // Use local fixture version
      }
    ];
    
    for (const flow of mutatedFlows) {
      if (fs.existsSync(flow.path)) {
        await this.runFlow(flow.path, flow.name, 3); // Fewer attempts for mutation testing
      }
    }
  }
}

export async function runCompleteFlowTests() {
  const tester = new CompleteFlowTester();
  
  logger.info('🚀 Starting complete flow tests');
  
  try {
    // Run standard flows
    await tester.runCompleteFlows();
    
    // Run mutated flows for resilience testing
    await tester.runMutatedFlows();
    
    // Generate and save report
    const report = tester.generateReport();
    const reportPath = path.join(process.cwd(), 'var', 'runs', `complete-flows-${Date.now()}.md`);
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, report, 'utf-8');
    
    logger.info({ reportPath }, '📊 Flow test report generated');
    console.log(report);
    
    // Determine exit code based on results
    const results = tester['results'];
    const totalSuccesses = results.filter(r => r.success).length;
    const totalRuns = results.length;
    const successRate = totalRuns > 0 ? (totalSuccesses / totalRuns) * 100 : 0;
    
    if (successRate >= 90) {
      console.log('✅ Complete flows ready for production');
      process.exit(0);
    } else {
      console.log(`❌ Success rate ${successRate.toFixed(1)}% below production threshold (90%)`);
      process.exit(1);
    }
    
  } catch (error) {
    logger.error({ error }, 'Complete flow testing failed');
    process.exit(1);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runCompleteFlowTests().catch(console.error);
} 