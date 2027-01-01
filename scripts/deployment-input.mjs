import { parseManifest } from '@1hive/honey-sdk/manifest';
import { parseTestDaoManifest } from '@1hive/honey-sdk/test-dao-manifest';

// Translate SDK deployment roles to the indexer's existing data-source names.
export function deploymentInput(input) {
  if (input?.kind === 'test-dao') return parseTestDaoManifest(input);
  if (input?.kind !== 'local-fork') return input;
  const fork = parseManifest(input);
  const contracts = fork.contracts;
  return {
    chainId: fork.chainId,
    sourceBlock: fork.seedCheckpoint,
    ...(contracts.KlerosAgreementAdapter ? { agreementAdapter: contracts.KlerosAgreementAdapter } : {}),
    contracts: {
      ConvictionVoting: contracts.ConvictionVoting,
      DecisionVoting: contracts.DecisionVoting,
      Agreement: contracts.Agreement,
      Honey: contracts.DemoHoney,
      IdentityRegistry: contracts.OptimisticIdentityRegistry,
      KeeperCore: contracts.KlerosCore,
      ...(contracts.DisputeKit ? { DisputeKit: contracts.DisputeKit } : {}),
    },
  };
}
