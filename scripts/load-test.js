'use strict';

// Simple zero-dependency HTTP load test (Bonus: load testing & analysis).
// Usage: node scripts/load-test.js [url] [requests] [concurrency]
// Example: node scripts/load-test.js http://127.0.0.1:8080/health 200 20

const targetUrl = process.argv[2] || 'http://127.0.0.1:8080/health';
const totalRequests = Math.max(1, Number(process.argv[3] || 200));
const concurrency = Math.max(1, Math.min(totalRequests, Number(process.argv[4] || 20)));

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function runLoadTest() {
  const latencies = [];
  let nextIndex = 0;
  let okCount = 0;
  let errCount = 0;
  const statusCounts = {};

  const startedAt = performance.now();

  async function worker() {
    while (true) {
      const idx = nextIndex++;
      if (idx >= totalRequests) return;
      const reqStart = performance.now();
      try {
        const res = await fetch(targetUrl);
        await res.arrayBuffer();
        const elapsed = performance.now() - reqStart;
        latencies.push(elapsed);
        statusCounts[res.status] = (statusCounts[res.status] || 0) + 1;
        if (res.ok) okCount += 1;
        else errCount += 1;
      } catch {
        errCount += 1;
        statusCounts.NETWORK_ERROR = (statusCounts.NETWORK_ERROR || 0) + 1;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalMs = performance.now() - startedAt;
  latencies.sort((a, b) => a - b);

  const avg = latencies.length > 0
    ? latencies.reduce((a, b) => a + b, 0) / latencies.length
    : 0;

  const summary = {
    url: targetUrl,
    totalRequests,
    concurrency,
    totalDurationMs: Number(totalMs.toFixed(1)),
    throughputRps: Number(((totalRequests / totalMs) * 1000).toFixed(2)),
    okCount,
    errorCount: errCount,
    errorRatePercent: Number(((errCount / totalRequests) * 100).toFixed(2)),
    latencyMs: {
      min: Number((latencies[0] || 0).toFixed(2)),
      avg: Number(avg.toFixed(2)),
      p50: Number(percentile(latencies, 50).toFixed(2)),
      p95: Number(percentile(latencies, 95).toFixed(2)),
      p99: Number(percentile(latencies, 99).toFixed(2)),
      max: Number((latencies[latencies.length - 1] || 0).toFixed(2)),
    },
    statusCounts,
  };

  console.log(JSON.stringify(summary, null, 2));
  if (errCount > 0) process.exitCode = 1;
}

runLoadTest();
