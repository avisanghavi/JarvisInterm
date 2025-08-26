import { parseIntent } from "@orchestrator/parse-intent";
import { toMCP } from "@orchestrator/to-mcp";
import { runMCP } from "@executor/run-mcp";
import { logger } from "@common/pino";

async function simulate() {
  logger.info("🎭 Starting Jarvis simulation...");
  
  // Example simulation
  const intent = await parseIntent("Draft an email", "http://localhost:5179/gmail/compose.html");
  logger.info({ intent }, "Parsed intent");
  
  const mcp = toMCP(intent);
  logger.info({ mcp }, "Generated MCP");
  
  const result = await runMCP(mcp);
  logger.info({ result }, "Execution result");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  simulate().catch(console.error);
} 