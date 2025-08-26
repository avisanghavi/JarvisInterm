import { db } from "./db";
import { randomUUID } from "node:crypto";

export function recordRun(meta: { skill_id: string; status: string }) {
  const id = randomUUID();
  db.prepare("INSERT INTO runs (id, skill_id, status, started_at, ended_at) VALUES (?, ?, ?, datetime('now'), datetime('now'))")
    .run(id, meta.skill_id, meta.status);
  return id;
}

export function upsertSelectorRepair(skillId: string, stepIdx: number, fromSel: string, toSel: string, reason: string, confidence: number) {
  const id = randomUUID();
  db.prepare("INSERT INTO repairs (id, from_selector_id, to_selector_id, reason, confidence, last_used_at) VALUES (?, ?, ?, ?, ?, datetime('now'))")
    .run(id, fromSel, toSel, reason, confidence);
  db.prepare("INSERT OR REPLACE INTO selectors (id, skill_id, step_idx, prefer, fallbacks_json, success_rate) VALUES (?, ?, ?, ?, ?, ?)")
    .run(randomUUID(), skillId, stepIdx, toSel, JSON.stringify([fromSel]), 0.5);
  return id;
} 