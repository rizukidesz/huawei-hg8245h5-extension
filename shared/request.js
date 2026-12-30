// One deadline for the headers and the entire decoded response body.
export async function boundedFetch(url, init = {}, { limit, timeout = 12000, binary = false, progress } = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isFinite(timeout) || timeout <= 0) throw new RangeError('Invalid limits');
  const control = new AbortController();
  const abort = () => control.abort();
  const timer = setTimeout(abort, timeout);
  const parent = init.signal;
  parent?.addEventListener('abort', abort, { once: true });
  let reader, complete = false;
  const cancel = () => { reader?.cancel().catch(() => {}); };
  control.signal.addEventListener('abort', cancel, { once: true });
  try {
    parent?.throwIfAborted();
    const response = await fetch(url, {
      credentials: 'omit', ...init, signal: control.signal, redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer'
    });
    reader = response.body?.getReader();
    if (!response.ok || response.redirected || !reader) {
      const error = new Error('Response unavailable');
      error.status = response.status;
      throw error;
    }
    if (Number(response.headers.get('content-length')) > limit) throw new RangeError('Response too large');
    const decoder = binary ? null : new TextDecoder('utf-8', { fatal: true });
    let bytes = 0, text = '';
    for (;;) {
      control.signal.throwIfAborted();
      const { value, done } = await reader.read();
      control.signal.throwIfAborted();
      if (done) break;
      if (value.byteLength > limit - bytes) throw new RangeError('Response too large');
      bytes += value.byteLength;
      if (decoder) text += decoder.decode(value, { stream: true });
      progress?.(bytes);
    }
    complete = true;
    return binary ? bytes : text + decoder.decode();
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener('abort', abort);
    if (!complete) control.abort();
    reader?.releaseLock();
  }
}
