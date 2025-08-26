import { ParsedIntent } from "@common/types";
import { llmCache } from "./cache";
import { logger } from "@common/pino";

const TIMEOUT_MS = 1000;
const MAX_RETRIES = 2;

async function withTimeout<T>(promise: Promise<T>, timeoutMs = TIMEOUT_MS): Promise<T> {
  let timeoutHandle: NodeJS.Timeout | undefined;
  
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error("llm_timeout"));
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

export type LLMProvider = "gpt5" | "claude" | "gpt4o";

export class LLMClient {
  constructor(private provider = (process.env.LLM_PROVIDER as LLMProvider) || "gpt5") {
    logger.info({ provider: this.provider }, "LLM client initialized");
  }

  private getCacheKey(nl: string, url: string): string {
    return `intent:${this.provider}:${Buffer.from(`${nl}:${url}`).toString('base64').slice(0, 32)}`;
  }

  async parseIntent(nl: string, url: string): Promise<ParsedIntent> {
    const startTime = performance.now();
    
    // Check cache first
    const cacheKey = this.getCacheKey(nl, url);
    const cached = llmCache.get<ParsedIntent>(cacheKey);
    if (cached) {
      logger.debug({ provider: this.provider, cached: true }, "LLM cache hit");
      return cached;
    }

    const systemPrompt = `Return strict JSON: {"platform": "...", "goal":"...", "slots":{}}. 
If url includes mail.google.com → platform=gmail; hubspot.com → hubspot. 
Common goals: draft_email, create_list, send_email, update_contact.
Only include fields you're confident about. No explanation, just JSON.`;

    const userPrompt = `url=${url}\ncommand=${nl}`;

    let lastError: Error | null = null;
    
    // Try with retries
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        logger.debug({ 
          provider: this.provider, 
          attempt, 
          nl: nl.slice(0, 50),
          url 
        }, "Calling LLM provider");

        let result: ParsedIntent;

        if (this.provider === "claude") {
          result = await this.callAnthropic(systemPrompt, userPrompt, attempt > 1);
        } else {
          // Default to OpenAI (gpt5, gpt4o, etc.)
          result = await this.callOpenAI(systemPrompt, userPrompt, attempt > 1);
        }

        // Cache successful result
        llmCache.set(cacheKey, result);
        
        const duration = performance.now() - startTime;
        logger.info({ 
          provider: this.provider, 
          attempt, 
          duration: Math.round(duration),
          result 
        }, "LLM intent parsing succeeded");

        return result;

      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        const duration = performance.now() - startTime;
        
        logger.warn({ 
          provider: this.provider, 
          attempt, 
          duration: Math.round(duration),
          error: lastError.message 
        }, `LLM attempt ${attempt} failed`);

        // If it's a timeout and we have retries left, try with shorter prompt
        if (lastError.message.includes("llm_timeout") && attempt < MAX_RETRIES) {
          continue;
        }
        
        // If not a timeout or last attempt, break
        if (!lastError.message.includes("llm_timeout") || attempt === MAX_RETRIES) {
          break;
        }
      }
    }

    // All attempts failed, return fallback
    logger.error({ 
      provider: this.provider, 
      error: lastError?.message,
      nl: nl.slice(0, 50) 
    }, "All LLM attempts failed, using fallback");

    return this.getFallbackIntent(nl, url);
  }

  private async callOpenAI(systemPrompt: string, userPrompt: string, isRetry = false): Promise<ParsedIntent> {
    const apiKey = process.env.LLM_API_KEY;
    if (!apiKey) {
      throw new Error("LLM_API_KEY not configured");
    }

    // Use shorter prompt on retry
    const prompt = isRetry ? 
      "Return JSON: {platform, goal, slots}. Gmail→gmail, HubSpot→hubspot." : 
      systemPrompt;

    const body = {
      model: this.provider === "gpt4o" ? "gpt-4o" : "gpt-4o-mini", // Fallback to available model
      messages: [
        { role: "system", content: prompt },
        { role: "user", content: userPrompt }
      ],
      max_tokens: 150,
      temperature: 0.1,
      response_format: { type: "json_object" }
    };

    const response = await withTimeout(
      fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      })
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenAI API error: ${response.status} ${errorText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    
    if (!content) {
      throw new Error("No content in OpenAI response");
    }

    return JSON.parse(extractJson(content));
  }

  private async callAnthropic(systemPrompt: string, userPrompt: string, isRetry = false): Promise<ParsedIntent> {
    const apiKey = process.env.LLM_API_KEY;
    if (!apiKey) {
      throw new Error("LLM_API_KEY not configured");
    }

    // Use shorter prompt on retry
    const prompt = isRetry ? 
      "Return JSON: {platform, goal, slots}. Gmail→gmail, HubSpot→hubspot." : 
      systemPrompt;

    const body = {
      model: "claude-3-5-sonnet-20241022",
      max_tokens: 150,
      temperature: 0.1,
      system: prompt,
      messages: [
        { role: "user", content: userPrompt }
      ]
    };

    const response = await withTimeout(
      fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json"
        },
        body: JSON.stringify(body)
      })
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Anthropic API error: ${response.status} ${errorText}`);
    }

    const data = await response.json();
    const content = data.content?.[0]?.text;
    
    if (!content) {
      throw new Error("No content in Anthropic response");
    }

    return JSON.parse(extractJson(content));
  }

  private getFallbackIntent(nl: string, url: string): ParsedIntent {
    // Smart fallback based on URL and keywords
    if (/mail\.google\.com/.test(url)) {
      return { 
        platform: "gmail", 
        goal: "draft_email", 
        slots: { 
          to: this.extractEmail(nl) || "", 
          subject: this.extractSubject(nl) || "",
          body: ""
        } 
      };
    }
    
    if (/hubspot\.com/.test(url)) {
      return { 
        platform: "hubspot", 
        goal: "create_list", 
        slots: { 
          limit: 15, 
          timeframe: "last_7_days",
          list_name: this.extractListName(nl) || "New List"
        } 
      };
    }
    
    return { platform: "unknown", goal: "unknown", slots: {} };
  }

  private extractEmail(text: string): string | null {
    const emailMatch = text.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/);
    return emailMatch ? emailMatch[0] : null;
  }

  private extractSubject(text: string): string | null {
    const subjectMatch = text.match(/(?:subject|about|regarding)\s+["""]([^"""]+)["""]/i);
    return subjectMatch ? subjectMatch[1] : null;
  }

  private extractListName(text: string): string | null {
    const listMatch = text.match(/(?:list|group)\s+(?:called|named)\s+["""]([^"""]+)["""]/i);
    return listMatch ? listMatch[1] : null;
  }
}

function extractJson(text: string): string {
  // Try to find JSON object in the response
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("no_json_found");
  }
  return jsonMatch[0];
} 