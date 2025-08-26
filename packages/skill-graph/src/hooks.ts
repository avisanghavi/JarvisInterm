import { db } from "./db";
import { logger } from "@common/pino";
import type { MCP, SelectorSpec } from "@common/types";

export interface RepairApplication {
  step_index: number;
  original_selector: string;
  repaired_selector: SelectorSpec;
  confidence: number;
  reason: string;
}

/**
 * Apply learned corrections from the skill graph to an MCP before execution.
 * This allows Jarvis to automatically use previously successful repairs.
 */
export async function applyRepairsToMCP(mcp: MCP): Promise<{
  mcp: MCP;
  corrections_applied: number;
  repairs: RepairApplication[];
}> {
  logger.debug({ mcp_id: mcp.id, goal: mcp.goal }, "Searching skill graph for applicable repairs");
  
  const repairs: RepairApplication[] = [];
  let corrections_applied = 0;
  
  try {
    // Clone the MCP to avoid mutation
    const repairedMCP: MCP = JSON.parse(JSON.stringify(mcp));
    
    // Query for repairs based on platform and goal
    const repairQuery = db.prepare(`
      SELECT 
        r.from_selector_id,
        r.to_selector_id, 
        r.reason,
        r.confidence,
        s.step_idx,
        s.prefer as repaired_prefer,
        s.fallbacks_json as repaired_fallbacks
      FROM repairs r
      JOIN selectors s ON r.to_selector_id = s.prefer
      JOIN skills sk ON s.skill_id = sk.id
      WHERE sk.platform = ? AND sk.goal = ?
        AND r.confidence > 0.7
      ORDER BY r.confidence DESC, r.last_used_at DESC
    `);
    
    const availableRepairs = repairQuery.all(mcp.platform, mcp.goal) as Array<{
      from_selector_id: string;
      to_selector_id: string;
      reason: string;
      confidence: number;
      step_idx: number;
      repaired_prefer: string;
      repaired_fallbacks: string | null;
    }>;
    
    logger.debug({ 
      mcp_id: mcp.id, 
      available_repairs: availableRepairs.length 
    }, "Found potential repairs in skill graph");
    
    // Apply repairs to matching steps
    for (let stepIndex = 0; stepIndex < repairedMCP.steps.length; stepIndex++) {
      const step = repairedMCP.steps[stepIndex];
      
      if (!step.selector?.prefer) continue;
      
      // Find repairs that match this step's selector
      const matchingRepairs = availableRepairs.filter((repair) => {
        return repair.from_selector_id === step.selector?.prefer && 
               repair.step_idx === stepIndex;
      });
      
      if (matchingRepairs.length > 0) {
        // Use the highest confidence repair
        const bestRepair = matchingRepairs[0];
        
        const originalSelector = step.selector.prefer;
        const repairedSelector: SelectorSpec = {
          prefer: bestRepair.repaired_prefer,
          fallback: bestRepair.repaired_fallbacks ? 
            JSON.parse(bestRepair.repaired_fallbacks) : 
            step.selector.fallback
        };
        
        // Apply the repair
        repairedMCP.steps[stepIndex].selector = repairedSelector;
        corrections_applied++;
        
        repairs.push({
          step_index: stepIndex,
          original_selector: originalSelector,
          repaired_selector: repairedSelector,
          confidence: bestRepair.confidence,
          reason: bestRepair.reason
        });
        
        logger.info({
          mcp_id: mcp.id,
          step_index: stepIndex,
          original_selector: originalSelector,
          repaired_selector: repairedSelector.prefer,
          confidence: bestRepair.confidence,
          reason: bestRepair.reason
        }, "🔧 Applied learned repair to MCP step");
        
        // Update last_used_at for this repair
        db.prepare("UPDATE repairs SET last_used_at = datetime('now') WHERE from_selector_id = ? AND to_selector_id = ?")
          .run(bestRepair.from_selector_id, bestRepair.to_selector_id);
      }
    }
    
    if (corrections_applied > 0) {
      logger.info({ 
        mcp_id: mcp.id, 
        corrections_applied, 
        total_steps: repairedMCP.steps.length 
      }, "✨ Applied learned corrections from skill graph");
    } else {
      logger.debug({ mcp_id: mcp.id }, "No applicable repairs found in skill graph");
    }
    
    return {
      mcp: repairedMCP,
      corrections_applied,
      repairs
    };
    
  } catch (error) {
    logger.error({ 
      error: error instanceof Error ? error.message : String(error),
      mcp_id: mcp.id 
    }, "❌ Error applying repairs from skill graph");
    
    // Return original MCP if repair application fails
    return {
      mcp,
      corrections_applied: 0,
      repairs: []
    };
  }
}

/**
 * Query the skill graph for the best known approach to a given goal
 */
export function querySkillGraphForGoal(platform: string, goal: string): {
  skill_id: string | null;
  confidence: number;
  last_success: string | null;
} {
  try {
    const query = db.prepare(`
      SELECT 
        sk.id as skill_id,
        AVG(CASE WHEN r.status = 'ok' THEN 1.0 ELSE 0.0 END) as success_rate,
        MAX(r.ended_at) as last_success,
        COUNT(*) as total_runs
      FROM skills sk
      LEFT JOIN runs r ON sk.id = r.skill_id
      WHERE sk.platform = ? AND sk.goal = ?
      GROUP BY sk.id
      ORDER BY success_rate DESC, last_success DESC
      LIMIT 1
    `);
    
    const result = query.get(platform, goal) as {
      skill_id: string;
      success_rate: number;
      last_success: string;
      total_runs: number;
    } | undefined;
    
    if (result) {
      return {
        skill_id: result.skill_id,
        confidence: result.success_rate || 0,
        last_success: result.last_success
      };
    }
    
    return {
      skill_id: null,
      confidence: 0,
      last_success: null
    };
    
  } catch (error) {
    logger.error({ error, platform, goal }, "Error querying skill graph");
    return {
      skill_id: null,
      confidence: 0,
      last_success: null
    };
  }
} 