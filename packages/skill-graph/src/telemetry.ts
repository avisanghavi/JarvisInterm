export type Metric = { name: string; value: number; labels?: Record<string, string> };
const buf: Metric[] = [];
export function pushMetric(m: Metric) { buf.push(m); }
export function snapshotMetrics() { return buf.splice(0, buf.length); } 