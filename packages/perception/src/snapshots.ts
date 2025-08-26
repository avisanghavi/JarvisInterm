import fs from "node:fs";
import path from "node:path";
export function saveText(runId: string, name: string, content: string) {
  const dir = path.join(process.cwd(), "var", "runs", runId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.txt`), content, "utf-8");
} 