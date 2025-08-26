import { MCP, ParsedIntent } from "@common/types";

export function toMCP(intent: ParsedIntent): MCP {
  if (intent.platform === "gmail" && intent.goal === "draft_email") {
    const { to = "", subject = "", body = "" } = intent.slots || {};
    return {
      id: "mcp_gmail_draft",
      platform: "gmail",
      goal: "draft_email",
      slots: { to, subject, body },
      steps: [
        { action: "navigate", target: "https://mail.google.com/" },
        { action: "click", selector: { prefer: "button:text('Compose')" } },
        { action: "type", selector: { prefer: "textarea[name=to]" }, value: to },
        { action: "type", selector: { prefer: "input[name=subjectbox]" }, value: subject },
        { action: "type", selector: { prefer: "div[aria-label='Message Body']" }, value: body }
      ],
      postconditions: [{ type: "dom-contains", query: "text='Draft saved'" }],
      risk_level: "low"
    };
  }
  if (intent.platform === "hubspot" && intent.goal === "create_list") {
    const { limit = 15, timeframe = "last_7_days" } = intent.slots || {};
    return {
      id: "mcp_hs_create_list",
      platform: "hubspot",
      goal: "create_list",
      slots: { limit, timeframe },
      steps: [
        { action: "navigate", target: "https://app.hubspot.com/contacts/lists/view" },
        { action: "click", selector: { prefer: "button:text('Create list')", fallback: ["[data-test=create-list]"] } },
        { action: "type", selector: { prefer: "input[placeholder*='Filter']" }, value: "website clicks last 7 days" },
        { action: "click", selector: { prefer: "button:text('Save')" } }
      ],
      postconditions: [{ type: "url-contains", value: "/lists/" }]
    };
  }
  return { id: "mcp_unknown", platform: intent.platform, goal: intent.goal, slots: intent.slots, steps: [] };
} 