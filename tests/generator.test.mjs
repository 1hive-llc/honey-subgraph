import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureRequest, generateFixture, manifest } from '../scripts/fixture.mjs';
import { generateDeployment } from '../scripts/generate.mjs';

test('the fixture writes a manifest and sources, including the additional pool token', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'synthetic-graph-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await generateFixture(dir);
  const yaml = await readFile(join(dir, 'subgraph.yaml'), 'utf8');
  assert.match(yaml, /startBlock: 5/);
  assert.match(yaml, /abstainId:\s+type: String\s+data: "1"/);
  assert.match(yaml, /name: PoolToken2/);
  assert.match(yaml, /name: SortitionModule[\s\S]*address: "0x000000000000000000000000000000000000000b"[\s\S]*StakeSet\(indexed address,uint256,uint256,uint256\)/);
  assert.match(yaml, /name: KeeperCore[\s\S]*NewPeriod\(indexed uint256,uint8\)[\s\S]*Draw\(indexed address,indexed uint256,uint256,uint256\)[\s\S]*JurorRewardPenalty\(indexed address,indexed uint256,indexed uint256,uint256,uint256,int256,int256,address\)/);
  assert.match(yaml, /name: KlerosAgreementAdapter[\s\S]*DisputeCreated\(indexed uint256,indexed uint256,bytes\)[\s\S]*EvidenceSubmitted\(indexed uint256,indexed address,bytes\)[\s\S]*RulingReceived\(indexed uint256,indexed uint256,uint256,uint256\)/);
  assert.match(yaml, /name: DisputeKit[\s\S]*VoteCast\(indexed uint256,indexed address,uint256\[\],indexed uint256,string\)/);
  assert.ok(yaml.includes(manifest.contracts.ConvictionVoting.address));
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'deployment.json'), 'utf8')), manifest);
});

test('the generator rejects a mismatched RPC chain before writing the subgraph manifest', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'synthetic-graph-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await assert.rejects(generateDeployment({
    manifest: { ...manifest, kind: undefined, chainId: 1 },
    startArg: '5', outArg: dir, rpc: 'http://127.0.0.1:1', request: fixtureRequest,
  }), /RPC chain does not match/);
  await assert.rejects(readFile(join(dir, 'subgraph.yaml')), { code: 'ENOENT' });
});

test('a generated local-fork manifest preserves the indexer role names', async () => {
  const { deploymentInput } = await import('../scripts/deployment-input.mjs');
  const addresses = Object.fromEntries(Object.entries(manifest.contracts).map(([name, pin]) => [name, pin.address]));
  const fork = deploymentInput({
    schemaVersion: 1,
    kind: 'local-fork',
    chainId: 31337,
    rpcUrl: 'http://127.0.0.1:1',
    sourceFork: { chainId: 100, ...manifest.sourceBlock },
    seedCheckpoint: { ...manifest.sourceBlock, blockNumber: 20, timestamp: 1 },
    contracts: {
      ...addresses, DemoHoney: addresses.Honey, KlerosCore: addresses.KeeperCore,
      OptimisticIdentityRegistry: addresses.IdentityRegistry,
      Kernel: addresses.Agreement, KlerosAgreementAdapter: manifest.agreementAdapter,
      DisputeKit: addresses.DisputeKit, IdentityRegistryEligibility: addresses.Agreement,
    },
    court: manifest.court,
    seed: {
      convictionProposalIds: [2], decisionVoteIds: [0], identityApplicationIds: [],
      linkedCase: { proposalId: 2, agreementActionId: 1, challengeId: 1, coreDisputeId: 1 },
    },
    actors: Object.fromEntries(
      ['proposer', 'challenger', 'verifiedKeeper', 'pendingApplicant'].map(name => [name, addresses.Honey]),
    ),
  });
  assert.equal(fork.chainId, 31337);
  assert.equal(fork.sourceBlock.blockNumber, 20);
  assert.equal(fork.agreementAdapter, manifest.agreementAdapter);
  assert.deepEqual(fork.contracts, addresses);
});
