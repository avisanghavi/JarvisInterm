import { MCP } from "@common/types";
import { assertValidMCP } from "@protocol/validate";

export function plan(mcp: MCP): MCP {
  // Fill trivial defaults; real logic later.
  if (!mcp.postconditions) mcp.postconditions = [];
  mcp.risk_level = mcp.risk_level || "low";
  assertValidMCP(mcp);
  return mcp;
} 