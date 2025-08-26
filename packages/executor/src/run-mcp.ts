import { MCP, ExecResult } from "@common/types";
import { getPage } from "./browser";
import { navigate, click, type } from "./dom";
import { checkPostcondition } from "./postconditions";
import { logger } from "@common/pino";

// Error taxonomy for structured failure handling
export type ExecutorErrorCode = 
  | 'selector_not_found' 
  | 'timeout' 
  | 'navigation_failed' 
  | 'postcondition_failed'
  | 'unknown_action'
  | 'browser_error';

export interface ExecutorError {
  code: ExecutorErrorCode;
  message: string;
  step_index?: number;
  selector?: string;
  action?: string;
}

const STEP_BUDGET_MS = 1500;
const TOTAL_BUDGET_MS = 30000; // 30 seconds max per MCP

async function withTimeout<T>(promise: Promise<T>, timeoutMs = STEP_BUDGET_MS, errorCode: ExecutorErrorCode = 'timeout'): Promise<T> {
  let timeoutHandle: NodeJS.Timeout | undefined;
  
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error(`Operation timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  
  try {
    const result = await Promise.race([promise, timeoutPromise]);
    return result;
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

async function executeStep(page: any, step: MCP['steps'][0], stepIndex: number): Promise<void> {
  logger.debug({ step, stepIndex }, "Executing step");
  
  try {
    if (step.action === "navigate" && step.target) {
      await withTimeout(navigate(page, step.target), STEP_BUDGET_MS, 'navigation_failed');
    } else if (step.action === "click" && step.selector) {
      await withTimeout(click(page, step.selector), STEP_BUDGET_MS, 'selector_not_found');
    } else if (step.action === "type" && step.selector && typeof step.value === "string") {
      await withTimeout(type(page, step.selector, step.value), STEP_BUDGET_MS, 'selector_not_found');
    } else {
      throw new Error(`Unknown or invalid action: ${step.action}`);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    let code: ExecutorErrorCode = 'browser_error';
    
    // Classify the error
    if (errorMessage.includes('timed out')) {
      code = 'timeout';
    } else if (errorMessage.includes('Selector not found')) {
      code = 'selector_not_found';
    } else if (errorMessage.includes('net::ERR_') || errorMessage.includes('Navigation')) {
      code = 'navigation_failed';
    } else if (errorMessage.includes('Unknown or invalid action')) {
      code = 'unknown_action';
    }
    
    const executorError: ExecutorError = {
      code,
      message: errorMessage,
      step_index: stepIndex,
      selector: step.selector?.prefer,
      action: step.action
    };
    
    logger.error({ executorError, step, stepIndex }, "Step execution failed");
    throw executorError;
  }
}

export async function runMCP(mcp: MCP, ctx: { browserEndpoint?: string } = {}): Promise<ExecResult> {
  const startTime = Date.now();
  let browser: any;
  let page: any;
  
  try {
    logger.info({ mcp_id: mcp.id, goal: mcp.goal }, "Starting MCP execution");
    
    // Set up browser with total timeout
    const browserSetup = getPage({ browserEndpoint: ctx.browserEndpoint });
    const browserResult = await withTimeout(browserSetup, 10000, 'browser_error');
    browser = browserResult.browser;
    page = browserResult.page;
    
    // Execute steps with individual timeouts
    for (let i = 0; i < mcp.steps.length; i++) {
      const step = mcp.steps[i];
      
      // Check total time budget
      if (Date.now() - startTime > TOTAL_BUDGET_MS) {
        throw new Error(`MCP execution exceeded total time budget of ${TOTAL_BUDGET_MS}ms`);
      }
      
      await executeStep(page, step, i);
      logger.debug({ step_index: i, action: step.action }, "Step completed successfully");
    }
    
    // Check postconditions
    for (const pc of mcp.postconditions || []) {
      const ok = await withTimeout(checkPostcondition(page, pc), STEP_BUDGET_MS, 'postcondition_failed');
      if (!ok) {
        const error: ExecutorError = {
          code: 'postcondition_failed',
          message: `Postcondition failed: ${pc.type}`,
        };
        return { 
          status: "failed", 
          details: error
        };
      }
    }
    
    const duration = Date.now() - startTime;
    logger.info({ mcp_id: mcp.id, duration }, "MCP execution completed successfully");
    
    return { status: "ok", details: { duration } };
    
  } catch (error) {
    const duration = Date.now() - startTime;
    
    // If it's already a structured ExecutorError, use it
    if (typeof error === 'object' && error && 'code' in error) {
      logger.error({ error, mcp_id: mcp.id, duration }, "MCP execution failed with structured error");
      return { 
        status: "failed", 
        details: error as ExecutorError
      };
    }
    
    // Otherwise, wrap in a generic error
    const executorError: ExecutorError = {
      code: 'browser_error',
      message: error instanceof Error ? error.message : String(error)
    };
    
    logger.error({ error: executorError, mcp_id: mcp.id, duration }, "MCP execution failed");
    return { 
      status: "failed", 
      details: executorError
    };
    
  } finally {
    try {
      if (browser) {
        await browser.close();
      }
    } catch (closeError) {
      logger.warn({ error: closeError }, "Error closing browser");
    }
  }
} 