import Ajv from "ajv";
import addFormats from "ajv-formats";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { MCP } from "@common/types";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const mcpSchema = JSON.parse(readFileSync(join(__dirname, "mcp.schema.json"), "utf-8"));

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validateMCPFn = ajv.compile<MCP>(mcpSchema);

export function validateMCP(mcp: MCP) {
  const ok = validateMCPFn(mcp);
  return { ok, errors: validateMCPFn.errors || [] };
}

export function assertValidMCP(mcp: MCP) {
  const { ok, errors } = validateMCP(mcp);
  if (!ok) throw new Error("Invalid MCP: " + JSON.stringify(errors, null, 2));
} 