import { MCP } from "@common/types";
import { riskOf } from "./risk";
export function shouldConfirm(mcp: MCP) {
  const r = riskOf(mcp);
  return r === "destructive" || r === "risky";
} 