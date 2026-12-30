import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import bridge from '../server/server.js';

test('only a paired extension can read status, never contact a device or stage files', async t => {
  const client = bridge.pair('a'.repeat(32), 0);
  let time = 0;
  const server = bridge.createBridge(client, 18746, () => time);
  server.listen(18746, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const headers = { origin: client.origin, authorization: 'Bearer ' + client.token };
  const request = (patch = {}, path = '/status', method = 'POST') =>
    fetch('http://127.0.0.1:18746' + path, { method, headers: { ...headers, ...patch } });
  for (const origin of ['', 'null', 'http://10.0.0.1', 'https://example.org', 'chrome-extension://' + 'b'.repeat(32)]) {
    assert.equal((await request({ origin })).status, 403);
  }
  for (const authorization of ['', 'Bearer ' + '0'.repeat(64)]) {
    assert.equal((await request({ authorization })).status, 403);
  }
  for (const path of ['/speed', '/telnet', '/update', '/status?host=x', '/']) {
    assert.equal((await request({}, path)).status, 403);
  }
  assert.equal((await request({}, '/status', 'GET')).status, 403);
  assert.deepEqual(await (await request()).json(), { version: bridge.VERSION, protocol: 1 });
  time = bridge.TTL;
  assert.equal((await request()).status, 403);
  assert.throws(() => bridge.pair(''));
  const unpaired = bridge.createBridge(null);
  unpaired.emit('request', { headers }, { setHeader() {}, writeHead(code) { assert.equal(code, 403); return this; }, end() {} });
});

test('launcher ignores old staging files', () => {
  assert.doesNotMatch(readFileSync('server/run.cmd', 'utf8'), /\.new|\b(move|ren|copy|del)\b/i);
  assert.doesNotMatch(readFileSync('server/server.js', 'utf8'), /fetch\(|node:fs|child_process|\.new\b/);
});
