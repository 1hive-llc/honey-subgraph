import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { deploymentInput } from './deployment-input.mjs';
import { indexedProposal } from '@1hive/honey-sdk/web/subgraph';

const [manifestPath, proposal, block, rpcUrl, graphUrl] = process.argv.slice(2);
const usage = 'Usage: node scripts/e2e.mjs MANIFEST PROPOSAL_ID RECEIPT_BLOCK RPC_URL GRAPH_URL';
if (!manifestPath || !/^\d+$/.test(proposal || '') || !/^\d+$/.test(block || '') || !rpcUrl || !graphUrl) throw Error(usage);
for (const endpoint of [rpcUrl, graphUrl]) {
  const url = new URL(endpoint);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.protocol !== 'http:' || url.username || url.password) {
    throw Error('Integration endpoints must be loopback HTTP URLs.');
  }
}

const input = JSON.parse(await readFile(manifestPath, 'utf8'));
if (!['local-fork', 'test-dao'].includes(input?.kind)) throw Error('Supply a generated local-fork or test-dao manifest.');
const manifest = deploymentInput(input);
const expected = Object.fromEntries(
  ['ConvictionVoting', 'DecisionVoting', 'Agreement', 'Honey'].map(name => {
    const contract = manifest.contracts[name];
    if (!contract) throw Error(`Missing contract ${name}`);
    return [name[0].toLowerCase() + name.slice(1), contract.address];
  }),
);
async function read(method, params = []) {
  const response = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  const body = await response.json();
  if (!response.ok || body.error) throw Error(`RPC read failed: ${method}`);
  return body.result;
}

assert.equal(Number(await read('eth_chainId')), manifest.chainId, 'RPC chain matches the generated manifest');
const canonical = async (height, hash) =>
  (await read('eth_getBlockByNumber', ['0x' + height.toString(16), false]))?.hash?.toLowerCase() === hash.toLowerCase();
assert.ok(await canonical(manifest.sourceBlock.blockNumber, manifest.sourceBlock.blockHash), 'RPC checkpoint matches');
const head = BigInt(await read('eth_blockNumber'));
const row = await indexedProposal(graphUrl, BigInt(proposal), head, fetch, BigInt(block), expected, canonical);
assert.ok(row, 'Expected a healthy index for the selected deployment at or past the proposal receipt block');
console.log(`Indexed proposal ${proposal} at or past receipt block ${block}.`);
