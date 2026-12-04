import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { generateFixture } from './fixture.mjs';

const scratch = await mkdtemp(join(resolve(process.env.GRAPH_OUTPUT_ROOT || tmpdir()), 'honey-graph-'));
const repo = process.cwd();
const matchstickVersion = '0.6.0';
const graph = join(repo, 'node_modules', '.bin', 'graph');
function run(command, args, cwd = repo) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`${command} exited with status ${result.status}`);
}

try {
  await generateFixture(scratch);
  const manifest = join(scratch, 'subgraph.yaml');
  run(graph, ['codegen', manifest, '--output-dir', join(scratch, 'generated')]);
  run(graph, ['build', manifest, '--output-dir', join(scratch, 'build')]);

  // A host symlink cannot resolve inside the test container.
  const dependencies = join(scratch, 'node_modules');
  await rm(dependencies);
  await cp(join(repo, 'node_modules'), dependencies, { recursive: true, verbatimSymlinks: true });
  await mkdir(join(scratch, 'tests', '.docker'));
  await mkdir(join(scratch, 'tests', '.bin'));
  await cp(join(repo, 'scripts', 'matchstick.Dockerfile'), join(scratch, 'tests', '.docker', 'Dockerfile'));
  await writeFile(join(scratch, 'tests', '.latest.json'), JSON.stringify({
    version: matchstickVersion, timestamp: Date.now(),
  }));
  const tests = spawnSync('script', ['-qec', 'npx graph test -d', '/dev/null'], {
    cwd: scratch, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (tests.stdout) process.stdout.write(tests.stdout);
  if (tests.error) throw tests.error;
  // Graph CLI 0.98 does not propagate the Docker child's exit status.
  if (tests.status !== 0 || !/All [1-9]\d* tests passed/i.test(tests.stdout)) {
    throw Error('Matchstick did not report that all mapping tests passed.');
  }
} finally {
  await rm(scratch, { recursive: true, force: true });
}
