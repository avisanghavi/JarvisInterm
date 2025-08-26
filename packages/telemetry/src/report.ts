import { snapshotMetrics } from "@graph/telemetry";
export function printReport() {
  const all = snapshotMetrics();
  console.log(JSON.stringify(all, null, 2));
} 