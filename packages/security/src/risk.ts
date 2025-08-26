import { MCP } from "@common/types";
export function riskOf(mcp: MCP): "low" | "risky" | "destructive" {
  return mcp.risk_level || "low";
} 