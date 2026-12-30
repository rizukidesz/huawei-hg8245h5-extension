'use strict';
// Single worker, fixed payloads, one wall-clock budget. No retry or fallback host.
let speedTask = null;
let speedSummary = '';
async function measureSpeed(request, signal, clock = () => performance.now()) {
  const start = clock();
  const end = start + 15000;
  const bytes = 8000000, upload = 1000000;
  const result = { received: 0, acknowledged: 0, elapsed: 0, partial: true };
  const rate = (count, ms) => Math.round(count * 8 / Math.max(1, ms) / 100) / 10;
  try {
    const size = await request('https://t0.speed.cloudflare.com/__down?bytes=' + bytes,
      { signal }, { limit: bytes, timeout: end - clock(), binary: true, progress: n => { result.received = n; } });
    const middle = clock();
    if (size !== bytes || middle >= end || signal.aborted) return result;
    result.down = rate(size, middle - start);
    await request('https://t0.speed.cloudflare.com/__up', { method: 'POST', body: new Uint8Array(upload), signal },
      { limit: 4096, timeout: end - middle, binary: true });
    const last = clock();
    if (last >= end || signal.aborted) return result;
    result.acknowledged = upload;
    result.up = rate(upload, last - middle);
    result.partial = false;
  } catch { result.partial = true; }
  finally { result.elapsed = Math.round(clock() - start); }
  return result;
}
function stopSpeed() { speedTask?.abort(); }
async function runSpeed() {
  if (speedTask || !confirm('Contact Cloudflare? Up to 8 MB down and 1 MB up, plus protocol overhead. Your IP will be visible to Cloudflare.')) return;
  const task = speedTask = new AbortController();
  const btn = $('#speed-run'), stop = $('#speed-stop');
  btn.disabled = true;
  stop.disabled = false;
  $('#speed-status').textContent = 'Measuring browser connection…';
  try {
    const r = await measureSpeed(requestData, task.signal);
    speedSummary = 'Browser · ' + (r.partial ? 'Partial or cancelled. ' : r.down + ' Mbps down, ' + r.up + ' Mbps up. ') +
      r.received + ' bytes read, ' + r.acknowledged + ' upload bytes confirmed in ' + r.elapsed + ' ms.';
    if ($('#speed-status')) $('#speed-status').textContent = speedSummary;
  } finally {
    speedTask = null;
    if ($('#speed-run')) $('#speed-run').disabled = false;
    if ($('#speed-stop')) $('#speed-stop').disabled = true;
  }
}
