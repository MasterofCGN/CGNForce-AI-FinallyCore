import os from "node:os";
import { statfs } from "node:fs/promises";

const bytesToMiB = (value) => Math.round(value / 1024 / 1024);
const bytesToGiB = (value) => Number((value / 1024 ** 3).toFixed(2));

function cpuTotals() {
  return os.cpus().map((cpu) => {
    const times = cpu.times;
    const total = Object.values(times).reduce((sum, value) => sum + value, 0);
    return { total, idle: times.idle };
  });
}

async function sampleCpuUsage(sampleMs = 120) {
  const before = cpuTotals();
  await new Promise((resolve) => setTimeout(resolve, sampleMs));
  const after = cpuTotals();
  const samples = after.map((current, index) => {
    const previous = before[index];
    if (!previous) return null;
    const total = current.total - previous.total;
    const idle = current.idle - previous.idle;
    return total > 0 ? Math.max(0, Math.min(100, (total - idle) / total * 100)) : null;
  }).filter((value) => value !== null);
  return samples.length ? Number((samples.reduce((sum, value) => sum + value, 0) / samples.length).toFixed(1)) : null;
}

export async function collectMetrics({ diskPath = process.cwd(), now = new Date() } = {}) {
  const totalMemoryBytes = os.totalmem();
  const freeMemoryBytes = os.freemem();
  const cpus = os.cpus();
  const cpuUsagePercent = await sampleCpuUsage();
  let disk = null;
  try {
    const stats = await statfs(diskPath);
    const totalBytes = Number(stats.blocks) * Number(stats.bsize);
    const freeBytes = Number(stats.bavail) * Number(stats.bsize);
    disk = {
      path: diskPath,
      totalGiB: bytesToGiB(totalBytes),
      freeGiB: bytesToGiB(freeBytes),
      usedGiB: bytesToGiB(Math.max(0, totalBytes - freeBytes)),
      usedPercent: totalBytes > 0 ? Number(((totalBytes - freeBytes) / totalBytes * 100).toFixed(1)) : null
    };
  } catch {
    disk = { path: diskPath, unavailable: true };
  }
  const networkInterfaces = os.networkInterfaces();
  const networkInterfaceCount = Object.values(networkInterfaces).filter(Boolean).length;
  return {
    observedAt: now.toISOString(),
    host: { platform: process.platform, architecture: process.arch, hostname: os.hostname(), uptimeSeconds: Math.floor(os.uptime()), processUptimeSeconds: Math.floor(process.uptime()) },
    cpu: { model: cpus[0]?.model || "unknown", logicalCores: cpus.length, usagePercent: cpuUsagePercent, loadAverage: os.loadavg().map((value) => Number(value.toFixed(2))) },
    memory: { totalMiB: bytesToMiB(totalMemoryBytes), freeMiB: bytesToMiB(freeMemoryBytes), usedMiB: bytesToMiB(totalMemoryBytes - freeMemoryBytes), usedPercent: Number(((totalMemoryBytes - freeMemoryBytes) / totalMemoryBytes * 100).toFixed(1)) },
    disk,
    network: { interfaceCount: networkInterfaceCount },
    process: { pid: process.pid, nodeVersion: process.version, rssMiB: bytesToMiB(process.memoryUsage().rss), heapUsedMiB: bytesToMiB(process.memoryUsage().heapUsed) }
  };
}
