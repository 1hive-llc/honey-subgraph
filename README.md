# Honey subgraph

A subgraph for Honey governance deployments on Gnosis: proposals, support and conviction, decisions, challenges, Disputes, Keepers, evidence and the common pool. Web apps, the CLI and agent tools read lists and history from it.

**Status:** not yet implemented. This repository holds the plan and will hold the schema, mappings, tests and a one-command graph-node setup.

## Planned contents

- `schema.graphql`: entities named after member concepts (see the [Honey standards glossary](https://github.com/1hive-llc/honey-standards/blob/main/glossary.md)).
- `subgraph.yaml` per deployment manifest, starting at the deployment block.
- Event-handler mappings with unit tests on synthetic events.
- `docker-compose.yml` for graph-node, Postgres and IPFS, for local development and hosting.
- An end-to-end setup that indexes a local Gnosis fork producing a block every five seconds.

This repository follows the [Honey standards](https://github.com/1hive-llc/honey-standards): principles, protocol layer and the indexer guide. Contracts and ABIs come from [honey-protocol](https://github.com/1hive-llc/honey-protocol).

## License

[MIT](LICENSE), copyright 1Hive LLC.
