'use strict';
// No router access, remote downloads, filesystem writes or command execution.
const http = require('node:http');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { createInterface } = require('node:readline/promises');
const VERSION = '0.4.1';
const PROTOCOL = 1;
const TTL = 10 * 60 * 1000;

function pair(id, now = Date.now()) {
  if (!/^[a-p]{32}$/.test(id)) throw new Error('Invalid extension ID.');
  return Object.freeze({
    origin: 'chrome-extension://' + id,
    token: randomBytes(32).toString('hex'),
    expires: now + TTL
  });
}

function createBridge(client, port = 18745, clock = Date.now) {
  const server = http.createServer({ maxHeaderSize: 4096, headersTimeout: 5000, requestTimeout: 5000 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Connection', 'close');
    const deny = () => res.writeHead(403).end();
    if (!client || clock() >= client.expires || req.headers.host !== '127.0.0.1:' + port ||
        req.headers.origin !== client.origin || req.url !== '/status' ||
        req.headers['transfer-encoding'] || (req.headers['content-length'] || '0') !== '0') return deny();
    res.setHeader('Access-Control-Allow-Origin', client.origin);
    res.setHeader('Vary', 'Origin');
    // A preflight returns no data and grants no operation.
    if (req.method === 'OPTIONS' && req.headers['access-control-request-method'] === 'POST') {
      res.setHeader('Access-Control-Allow-Headers', 'Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'POST');
      return res.writeHead(204).end();
    }
    const auth = req.headers.authorization || '';
    if (req.method !== 'POST' || !/^Bearer [0-9a-f]{64}$/.test(auth) ||
        !timingSafeEqual(Buffer.from(auth.slice(7)), Buffer.from(client.token))) return deny();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ version: VERSION, protocol: PROTOCOL }));
  });
  server.maxConnections = 8;
  server.setTimeout(5000, socket => socket.destroy());
  return server;
}

async function main() {
  if (Number(process.versions.node.split('.')[0]) < 22) {
    throw new Error('Node 22+ required. Found ' + process.versions.node);
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Pair from an interactive terminal.');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let client;
  try {
    client = pair((await rl.question('Paste the extension ID from Options to allow local status only: ')).trim());
  } finally { rl.close(); }
  const server = createBridge(client);
  server.on('error', () => { console.error('Cannot start on loopback port 18745.'); process.exitCode = 1; });
  server.listen(18745, '127.0.0.1', () => {
    console.log('Local status only. Paste this private pairing token into Options (expires in 10 minutes):');
    console.log(client.token);
    setTimeout(() => server.close(), client.expires - Date.now()).unref();
  });
}

if (require.main === module) main().catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = { createBridge, pair, VERSION, PROTOCOL, TTL };
