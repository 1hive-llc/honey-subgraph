import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateDeployment } from './generate.mjs';

const address = number => '0x' + number.toString(16).padStart(40, '0');
const hash = '0x' + 'aa'.repeat(32);
const names = ['ConvictionVoting', 'DecisionVoting', 'Honey', 'IdentityRegistry', 'KeeperCore', 'Agreement'];

export const manifest = {
  schemaVersion: 1,
  kind: 'test-dao',
  chainId: 100,
  sourceBlock: { blockNumber: 12, blockHash: hash },
  contracts: {
    ...Object.fromEntries(names.map((name, index) => [name, { address: address(index + 1) }])),
    DisputeKit: { address: address(10) },
  },
  tokens: { HNY: address(3), STABLE: address(7) },
  collateralSpender: address(6),
  agreementAdapter: address(9),
  agreementArbitrators: [address(9)],
  court: { keeperCourtId: 1, adapterFromBlock: 5 },
};

export async function fixtureRequest(_url, { body }) {
  const { id, method, params } = JSON.parse(body);
  let result;
  if (method === 'eth_chainId') result = '0x64';
  if (method === 'eth_getBlockByNumber' && params[0] === '0xc') result = { hash };
  if (method === 'eth_call' && params[0].to === manifest.contracts.ConvictionVoting.address) {
    if (params[0].data === '0xfbfa77cf') result = '0x' + address(8).slice(2).padStart(64, '0');
    if (params[0].data === '0x1522eb43') result = '0x' + '1'.padStart(64, '0');
  }
  if (method === 'eth_call' && params[0].to === manifest.contracts.KeeperCore.address && params[0].data === '0x2e1daf2f') {
    result = '0x' + address(11).slice(2).padStart(64, '0');
  }
  if (result === undefined) throw Error('Unexpected synthetic RPC request.');
  return Response.json({ jsonrpc: '2.0', id, result });
}

export async function generateFixture(outArg) {
  const output = await generateDeployment({
    manifest, startArg: '5', outArg, rpc: 'http://127.0.0.1:1', request: fixtureRequest,
  });
  await writeFile(join(output, 'deployment.json'), JSON.stringify(manifest, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await generateFixture(process.argv[2]);
}
