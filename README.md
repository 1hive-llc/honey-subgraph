# Honey subgraph

A self-hosted index of Honey governance events. The schema tracks proposals,
decisions, challenges, Keepers, Agreement signers, support, and common-pool
movements. Amounts are in token base units.

## Start here

- **See it running:** [preview.1hive.org](https://preview.1hive.org) is the Honey app on a test DAO. It uses DEMOHNY, a test token with no value. Wallets that held HNY on 28 November 2026 received some; if yours didn't, ask in the 1Hive Discord.
- **Using an agent?** Point it at this repository and have it read [`.honey`](.honey) first. It lists the commands, checks and rules for working here.
- **Found a problem or have an idea?** [Open an issue](https://github.com/1hive-llc/honey-subgraph/issues/new/choose) in this repository. Bugs, confusing wording and ideas are all welcome.
- **Want to change something?** Read [CONTRIBUTING.md](CONTRIBUTING.md). A pull request merges once CI passes. Changes to CI and repository rules also need a maintainer review (see [CODEOWNERS](.github/CODEOWNERS)).

## Development checks

Use Node.js 22, Docker on Linux x86-64, and the `script` terminal utility. Dependencies
include the pinned [Honey SDK](https://github.com/1hive-llc/honey-sdk) release.

```sh
npm ci
npm run check
npm audit --audit-level=high --omit=dev
npm run test:leaks
```

Checks generate a synthetic deployment manifest and Graph build, then run
Matchstick in Docker. Set `GRAPH_OUTPUT_ROOT` to an existing scratch parent
directory outside the checkout to override the system temp directory. To keep
a generated fixture for inspection, use a directory of your choice.

```sh
GRAPH_OUTPUT_DIR=${GRAPH_OUTPUT_DIR:-$(mktemp -d)}
npm run fixture -- "$GRAPH_OUTPUT_DIR"
npm run codegen -- "$GRAPH_OUTPUT_DIR/subgraph.yaml" --output-dir "$GRAPH_OUTPUT_DIR/generated"
npm run build -- "$GRAPH_OUTPUT_DIR/subgraph.yaml" --output-dir "$GRAPH_OUTPUT_DIR/build"
```

## Build and run a local index

Use a deployment manifest generated for your chosen deployment, with a Graph
network name matching the Compose configuration (defaults to `gnosis`). Set
`DEPLOYMENT_MANIFEST` to its path and `DEPLOYMENT_BLOCK` to the earliest deployment
receipt block so the index can reconstruct the full event history. Provide a
credential-free read-only `GRAPH_ETHEREUM_RPC` endpoint for the same chain that
both the generator and the container can reach. Graph Node can log its RPC URL.

The generator reads the common-pool address and reserved abstain ID from the
Conviction Voting contract and writes them to the generated manifest. Regenerate
and reindex if either changes.

```sh
GRAPH_OUTPUT_DIR=${GRAPH_OUTPUT_DIR:-$(mktemp -d)}
node scripts/generate.mjs "$DEPLOYMENT_MANIFEST" "$DEPLOYMENT_BLOCK" "$GRAPH_OUTPUT_DIR"
npm run codegen -- "$GRAPH_OUTPUT_DIR/subgraph.yaml" --output-dir "$GRAPH_OUTPUT_DIR/generated"
docker compose -p honey-indexer up -d
npx graph create --node http://127.0.0.1:38102/ honey/local
npx graph deploy --node http://127.0.0.1:38102/ --ipfs http://127.0.0.1:38105/ --version-label local --output-dir "$GRAPH_OUTPUT_DIR/build" honey/local "$GRAPH_OUTPUT_DIR/subgraph.yaml"
```

GraphQL is available at `http://127.0.0.1:38100/subgraphs/name/honey/local` and
index status at `http://127.0.0.1:38103/graphql`. Ports bind to loopback. Postgres
and IPFS use named volumes. Use a fresh index when changing deployments or RPCs.
Check `_meta { block { number } hasIndexingErrors }` against the chain head and
use the chain fallback if the index is stale or unhealthy.

### Optional local fork readback

For an already seeded local fork, use the `manifest.json` emitted by the
[honey-app demo seed launcher](https://github.com/1hive-llc/honey-app/tree/demo/local-dao).
The generator accepts its SDK `local-fork` manifest directly. Set
`LOCAL_RPC_URL` to the fork's loopback endpoint. The fork Compose configuration
connects to the host through a read-only bridge, so the fork can stay on loopback.

```sh
docker compose -p honey-fork -f docker-compose.fork.yml up -d
node scripts/fork-forward.mjs "$LOCAL_RPC_URL"
```

Keep the bridge open and run the following in another terminal. Use the earliest
deployment receipt for `DEPLOYMENT_BLOCK` and the synthetic proposal receipt for
`PROPOSAL_ID` and `RECEIPT_BLOCK`.

```sh
GRAPH_OUTPUT_DIR=${GRAPH_OUTPUT_DIR:-$(mktemp -d)}
GRAPH_ETHEREUM_RPC="$LOCAL_RPC_URL" node scripts/generate.mjs "$DEPLOYMENT_MANIFEST" "$DEPLOYMENT_BLOCK" "$GRAPH_OUTPUT_DIR"
npm run codegen -- "$GRAPH_OUTPUT_DIR/subgraph.yaml" --output-dir "$GRAPH_OUTPUT_DIR/generated"
npx graph create --node http://127.0.0.1:38202/ honey/fork
npx graph deploy --node http://127.0.0.1:38202/ --ipfs http://127.0.0.1:38205/ --version-label local --output-dir "$GRAPH_OUTPUT_DIR/build" honey/fork "$GRAPH_OUTPUT_DIR/subgraph.yaml"
node scripts/e2e.mjs "$DEPLOYMENT_MANIFEST" "$PROPOSAL_ID" "$RECEIPT_BLOCK" \
  "$LOCAL_RPC_URL" http://127.0.0.1:38200/subgraphs/name/honey/fork
```

The SDK checks the chain and deployment identities, requires a healthy index
at or above the receipt block, and checks the indexed block against the fork.

## Contributing

See the [repository contributor guide](.honey) for local rules and checks.
Report vulnerabilities through the [security policy](SECURITY.md).

## License

[MIT](LICENSE), copyright 1Hive LLC.
