# Honey subgraph

A self-hosted index of Honey governance events. Addresses and the starting block are deployment inputs; generated manifests and compiled output stay out of Git. The schema uses Proposal, Decision, Challenge, Keeper, Agreement signer, support and common-pool movement entities. Amounts are token base units.

## Build and run

Use Node 22+, a container engine with Compose, and a deployment manifest. Supply the **earliest deployment receipt block**, not a later configuration checkpoint; an index starting later cannot reconstruct earlier events. `GRAPH_ETHEREUM_RPC` must be a read-only RPC for the same chain. The generator reads the common-pool address and reserved abstain ID from the configured Conviction Voting contract and places them only in the ignored generated manifest. They are pinned for that deployment: regenerate and reindex if either changes. Graph-node can log its provider URL, so configure it with a public, credential-free endpoint; a private state endpoint may be supplied to the generator only through the environment.

```sh
npm ci
export GRAPH_ETHEREUM_RPC=https://example.invalid/gnosis
node scripts/generate.mjs /path/to/deployment-manifest.json DEPLOYMENT_BLOCK /tmp/honey-graph-deployment
npx graph codegen /tmp/honey-graph-deployment/subgraph.yaml --output-dir /tmp/honey-graph-deployment/generated
npx graph build /tmp/honey-graph-deployment/subgraph.yaml --output-dir /tmp/honey-graph-deployment/build
podman compose -p honey-indexer up -d
npx graph create --node http://127.0.0.1:38102/ honey/local
npx graph deploy --node http://127.0.0.1:38102/ --ipfs http://127.0.0.1:38105/ --version-label local --output-dir /tmp/honey-graph-deployment/build honey/local /tmp/honey-graph-deployment/subgraph.yaml
```

The GraphQL endpoint is `http://127.0.0.1:38100/subgraphs/name/honey/local`; the index status endpoint is `http://127.0.0.1:38103/graphql`. Bindings are loopback only. Postgres and IPFS use named volumes. A deployment or RPC change needs a fresh, independently verified index. A client must check `_meta { block { number } hasIndexingErrors }` against the chain head and fall back when unhealthy or stale. Events are historical observations, not signing authorization or live balance/allowance checks.

Mapping tests use synthetic events. Run `npx graph test` from the generated deployment directory. On hosts unsupported by Matchstick, replace its `node_modules` symlink with a copy of the repository dependencies in that temporary directory, then run `npx graph test -d` from there. The container runner requires a terminal. For the isolated five-second fork integration, set `HONEY_DEMO_REPO`, `HONEY_TEST_DAO_MANIFEST` and `CHROMIUM_PATH`, put Foundry on PATH, then run `node scripts/e2e.mjs`. The script uses its own loopback ports and a read-only bridge; no real wallet or Gnosis transaction is needed.

## License

[MIT](LICENSE), copyright 1Hive LLC.
