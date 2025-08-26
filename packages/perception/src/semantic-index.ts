export type TextIndex = { version: number; tokens: Record<string, number> };
export function buildIndex(text: string): TextIndex {
  const tokens: Record<string, number> = {};
  for (const t of text.toLowerCase().split(/\W+/)) tokens[t] = (tokens[t] || 0) + 1;
  return { version: 1, tokens };
} 