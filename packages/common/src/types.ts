export type SelectorSpec = { prefer?: string; fallback?: string[] };

export type MCP = {
  id: string;
  platform: "hubspot" | "gmail" | string;
  goal: string;
  slots?: Record<string, any>;
  steps: Array<{ action: string; selector?: SelectorSpec; value?: string; target?: string }>;
  postconditions?: Array<{ type: string; query?: string; value?: string }>;
  risk_level?: "low" | "risky" | "destructive";
};

export type ParsedIntent = {
  platform: "hubspot" | "gmail" | "unknown";
  goal: string;
  slots: Record<string, any>;
};

export type ExecResult = { status: "ok" | "failed"; details?: any; diffs?: any[] }; 