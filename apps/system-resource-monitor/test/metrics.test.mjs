import { describe, expect, it } from "vitest";
import { collectMetrics } from "../src/metrics.mjs";

describe("System Resource Monitor metrics", () => {
  it("returns finite CPU, memory, host and process measurements", async () => {
    const metrics = await collectMetrics();
    expect(metrics.host.platform).toBe(process.platform);
    expect(metrics.cpu.logicalCores).toBeGreaterThan(0);
    expect(metrics.cpu.usagePercent).toBeGreaterThanOrEqual(0);
    expect(metrics.cpu.usagePercent).toBeLessThanOrEqual(100);
    expect(metrics.cpu.loadAverage).toHaveLength(3);
    expect(metrics.memory.totalMiB).toBeGreaterThan(0);
    expect(metrics.memory.usedPercent).toBeGreaterThanOrEqual(0);
    expect(metrics.memory.usedPercent).toBeLessThanOrEqual(100);
    expect(metrics.process.pid).toBe(process.pid);
    expect(metrics.observedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("reports a disk measurement or a structured unavailable state", async () => {
    const metrics = await collectMetrics({ diskPath: process.cwd() });
    expect(metrics.disk.path).toBe(process.cwd());
    if (!metrics.disk.unavailable) {
      expect(metrics.disk.totalGiB).toBeGreaterThan(0);
      expect(metrics.disk.usedPercent).toBeGreaterThanOrEqual(0);
      expect(metrics.disk.usedPercent).toBeLessThanOrEqual(100);
    }
  });
});
