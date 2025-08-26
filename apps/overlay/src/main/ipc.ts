import { ipcMain } from "electron";
// Use path aliases now that packages are built
import { parseIntent } from "@jarvis/orchestrator";
import { toMCP } from "@jarvis/orchestrator";
import { plan } from "@jarvis/orchestrator";
import { applyRepairsToMCP } from "@jarvis/skill-graph";
import { runMCP } from "@jarvis/executor";
import { recordRun } from "@jarvis/skill-graph";
import { recordTiming, getPerformanceStats } from "@jarvis/common";
import { exportMetricsReport, recordPerformanceMetrics } from "@jarvis/telemetry";
import { logger } from "@jarvis/common";
import { randomUUID } from "node:crypto";
import type { MCP, ParsedIntent, ExecResult } from "@common/types";
import { ContextDetector } from "./context-detector";
import { BrowserInjector } from "./browser-injector";

interface NLCommandRequest {
  nl: string;
  url?: string; // Optional - will auto-detect if not provided
}

interface NLCommandResult {
  runId: string;
  intent: ParsedIntent;
  mcp: MCP;
  result: ExecResult;
  performance: {
    parse_ms: number;
    plan_ms: number;
    execute_ms: number;
    total_ms: number;
  };
  corrections_applied: number;
}

export function setupOrchestrationIPC() {
  const contextDetector = new ContextDetector();
  const browserInjector = new BrowserInjector();

  // Add IPC handler to get current browser context
  ipcMain.handle("jarvis:getCurrentContext", async () => {
    return await contextDetector.getCurrentBrowserContext();
  });

  ipcMain.handle("jarvis:nlCommand", async (event, request: NLCommandRequest): Promise<NLCommandResult> => {
    const runId = randomUUID();
    const startTime = performance.now();
    let parseTime = 0;
    let planTime = 0;
    let executeTime = 0;
    
    // Auto-detect current browser context if URL not provided
    let targetUrl = request.url;
    let browserContext = null;
    
    if (!targetUrl) {
      logger.debug({ runId }, "Auto-detecting current browser context");
      browserContext = await contextDetector.getCurrentBrowserContext();
      targetUrl = browserContext.url;
      
      logger.info({ 
        runId,
        detected_url: targetUrl,
        browser: browserContext.browser,
        title: browserContext.title
      }, "🔍 Detected current browser context");
    }
    
    logger.info({ 
      runId, 
      nl: request.nl, 
      url: targetUrl,
      auto_detected: !request.url
    }, "🚀 Starting contextual NL command execution");

    try {
      // 1) Parse natural language to intent with detected context
      logger.debug({ runId }, "Step 1: Parsing intent from natural language");
      const parseStart = performance.now();
      
      const intent = await parseIntent(request.nl, targetUrl);
      parseTime = performance.now() - parseStart;
      recordTiming('parse_intent', parseTime);
      
      logger.info({ 
        runId, 
        intent, 
        parse_ms: Math.round(parseTime) 
      }, "✅ Intent parsed successfully");

      // 2) Convert intent to MCP and plan
      logger.debug({ runId }, "Step 2: Converting intent to MCP and planning");
      const planStart = performance.now();
      
      let mcp: MCP = plan(toMCP(intent));
      planTime = performance.now() - planStart;
      recordTiming('generate_mcp', planTime);
      
      logger.info({ 
        runId, 
        mcp: { id: mcp.id, goal: mcp.goal, steps: mcp.steps.length }, 
        plan_ms: Math.round(planTime) 
      }, "✅ MCP generated and planned");

      // 3) Apply repairs from skill graph (learned corrections)
      logger.debug({ runId }, "Step 3: Applying learned corrections from skill graph");
      const repairStart = performance.now();
      
      const { mcp: repairedMCP, corrections_applied } = await applyRepairsToMCP(mcp);
      mcp = repairedMCP;
      const repairTime = performance.now() - repairStart;
      
      if (corrections_applied > 0) {
        logger.info({ 
          runId, 
          corrections_applied, 
          repair_ms: Math.round(repairTime) 
        }, "🔧 Applied learned corrections from skill graph");
      }

      // 4) Execute the MCP on current browser tab or new browser
      logger.debug({ runId }, "Step 4: Executing MCP");
      const executeStart = performance.now();
      
      let result: ExecResult;
      
      // If we have browser context, try to inject into current tab first
      if (browserContext && browserContext.browser !== 'unknown' && browserContext.url !== 'unknown') {
        logger.info({ runId, browser: browserContext.browser }, "Attempting injection into current browser tab");
        
        const injectionResult = await browserInjector.executeOnCurrentTab(mcp, {
          url: browserContext.url,
          browser: browserContext.browser
        });
        
        if (injectionResult.success) {
          result = { status: 'ok', details: injectionResult.data };
          logger.info({ runId }, "✅ Successfully executed on current browser tab");
        } else {
          logger.warn({ runId, error: injectionResult.error }, "⚠️ Tab injection failed, falling back to new browser");
          result = await runMCP(mcp, { browserEndpoint: process.env.BROWSER_WS_ENDPOINT });
        }
      } else {
        logger.info({ runId }, "No browser context detected, using new browser window");
        result = await runMCP(mcp, { browserEndpoint: process.env.BROWSER_WS_ENDPOINT });
      }
      
      executeTime = performance.now() - executeStart;
      recordTiming('total_execution', executeTime);
      
      const totalTime = performance.now() - startTime;
      
      // 5) Record the run in skill graph
      const runRecord = recordRun({
        skill_id: mcp.id,
        status: result.status
      });
      
      logger.info({ 
        runId, 
        result: result.status,
        execute_ms: Math.round(executeTime),
        total_ms: Math.round(totalTime)
      }, result.status === 'ok' ? "✅ MCP execution completed successfully" : "❌ MCP execution failed");

      // 6) Export performance metrics
      recordPerformanceMetrics(runId);
      const metricsPath = exportMetricsReport(runId);
      
      logger.debug({ 
        runId, 
        metricsPath, 
        performanceStats: getPerformanceStats() 
      }, "📊 Performance metrics exported");

      // 7) Return comprehensive result
      const response: NLCommandResult = {
        runId,
        intent,
        mcp,
        result,
        performance: {
          parse_ms: Math.round(parseTime),
          plan_ms: Math.round(planTime),
          execute_ms: Math.round(executeTime),
          total_ms: Math.round(totalTime)
        },
        corrections_applied
      };

      return response;

    } catch (error) {
      const totalTime = performance.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      logger.error({ 
        runId, 
        error: errorMessage, 
        total_ms: Math.round(totalTime) 
      }, "💥 NL command execution failed");

      // Record failed run
      recordRun({
        skill_id: `failed_${runId}`,
        status: 'failed'
      });

      // Return error result
      return {
        runId,
        intent: { platform: 'unknown', goal: 'failed', slots: {} },
        mcp: { id: `error_${runId}`, platform: 'unknown', goal: 'failed', steps: [] },
        result: { 
          status: 'failed', 
          details: { 
            code: 'orchestration_error',
            message: errorMessage 
          } 
        },
        performance: {
          parse_ms: Math.round(parseTime),
          plan_ms: Math.round(planTime),
          execute_ms: Math.round(executeTime),
          total_ms: Math.round(totalTime)
        },
        corrections_applied: 0
      };
    }
  });

  logger.info("🎛️ Orchestration IPC handlers registered");
} 