#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { runMCP } from "@executor/run-mcp";
import { assertValidMCP } from "@protocol/validate";
import { logger } from "@common/pino";
import type { MCP } from "@common/types";

async function runMCPFromFile(filePath: string) {
  try {
    logger.info(`🚀 Running MCP from: ${filePath}`);
    
    // Read and parse MCP file
    const mcpContent = fs.readFileSync(filePath, "utf-8");
    const mcp: MCP = JSON.parse(mcpContent);
    
    // Validate MCP
    assertValidMCP(mcp);
    logger.info({ mcp }, "✅ MCP validated successfully");
    
    // Execute MCP
    const startTime = performance.now();
    const result = await runMCP(mcp, { browserEndpoint: undefined });
    const duration = performance.now() - startTime;
    
    logger.info({ 
      result, 
      duration: `${Math.round(duration)}ms`,
      mcp_id: mcp.id 
    }, "🎯 MCP execution completed");
    
    if (result.status === "ok") {
      console.log(`✅ Success: ${mcp.id} completed in ${Math.round(duration)}ms`);
      process.exit(0);
    } else {
      console.log(`❌ Failed: ${mcp.id} - ${result.details?.error || 'Unknown error'}`);
      process.exit(1);
    }
    
  } catch (error) {
    logger.error({ error: error instanceof Error ? error.message : String(error) }, "❌ CLI execution failed");
    console.error(`❌ Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

// CLI entry point
const args = process.argv.slice(2);
if (args.length === 0) {
  console.log(`
🤖 Jarvis Headless CLI

Usage: 
  pnpm -w --filter @jarvis/headless run dev <mcp-file.json>

Examples:
  pnpm -w --filter @jarvis/headless run dev examples/mcps/gmail_draft.json
  
MCP files should contain valid JSON with an MCP structure.
`);
  process.exit(1);
}

const mcpFile = args[0];
if (!fs.existsSync(mcpFile)) {
  console.error(`❌ MCP file not found: ${mcpFile}`);
  process.exit(1);
}

// Run the MCP
runMCPFromFile(mcpFile).catch(console.error); 