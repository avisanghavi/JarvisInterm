import { LLMClient } from "@llm/client";
import { ParsedIntent } from "@common/types";

export async function parseIntent(nl: string, url: string): Promise<ParsedIntent> {
  const llm = new LLMClient();
  return llm.parseIntent(nl, url);
} 