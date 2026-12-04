import { createConnection } from 'node:net';
import { createInterface } from 'node:readline';
import { once } from 'node:events';

const rpc = new URL(process.argv[2] || '');
if (rpc.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(rpc.hostname) || rpc.username || rpc.password) {
  throw Error('Supply the generated fork RPC as a loopback HTTP URL.');
}
const methods = new Set([
  'eth_chainId', 'net_version', 'web3_clientVersion', 'eth_blockNumber',
  'eth_getBlockByNumber', 'eth_getBlockByHash', 'eth_getLogs',
  'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getBlockReceipts',
  'eth_getCode', 'eth_call', 'eth_getStorageAt', 'eth_getProof',
]);

async function forward(line) {
  const { id, body } = JSON.parse(line);
  try {
    const request = JSON.parse(body);
    const calls = Array.isArray(request) ? request : [request];
    if (!calls.every(call => methods.has(call?.method))) {
      return { id, status: 403, body: JSON.stringify({ error: 'RPC method is not read-only' }) };
    }
    const response = await fetch(rpc, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body,
      signal: AbortSignal.timeout(25000), redirect: 'error',
    });
    return { id, status: response.status, body: await response.text() };
  } catch {
    return { id, status: 502, body: JSON.stringify({ error: 'Fork RPC unavailable' }) };
  }
}

const bridge = createConnection(38210, '127.0.0.1');
await once(bridge, 'connect');
console.log('Connected to the local Graph Node RPC bridge.');
const lines = createInterface({ input: bridge });
lines.on('line', line => {
  void forward(line).then(
    reply => bridge.write(JSON.stringify(reply) + '\n'),
    error => bridge.destroy(error),
  );
});
await once(bridge, 'close');
