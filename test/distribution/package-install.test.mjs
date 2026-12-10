import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { checkProtocol } from '../helpers/protocol.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const registry = JSON.parse(readFileSync(join(root, 'server.json'), 'utf8'));

test('published tarball is one self-contained file and both executable names work', { timeout: 120_000 }, async () => {
  const directory = mkdtempSync(join(tmpdir(), 'joltsms-package-test-'));
  // The npm CLI packs and uploads the release, and customers install it with npm or npx.
  const npm = (args, cwd = root) => execFileSync('npm', args, {
    cwd, encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    assert.equal(registry.version, manifest.version);
    assert.equal(registry.packages[0].version, manifest.version);
    assert.equal(registry.name, manifest.mcpName);
    const packOutput = JSON.parse(npm(['pack', '--ignore-scripts', '--json', '--pack-destination', directory]));
    const packed = Array.isArray(packOutput) ? packOutput[0] : packOutput[manifest.name];
    assert.deepEqual(packed.files.map(({ path }) => path).sort(),
      ['LICENSE', 'README.md', 'THIRD_PARTY_LICENSES', 'dist/server.js', 'package.json']);
    for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies', 'bundleDependencies', 'bundledDependencies']) {
      assert.equal(manifest[field], undefined, `Published package must not declare ${field}`);
    }
    const licences = readFileSync(join(root, 'THIRD_PARTY_LICENSES'), 'utf8');
    for (const name of ['@modelcontextprotocol/sdk', 'zod', 'ajv']) {
      assert.match(licences, new RegExp(`^${name}@\\d`, 'm'), `Missing licence for bundled ${name}`);
    }
    // The server is stdio-only: the SDK's optional HTTP packages must stay out of the bundle.
    assert.doesNotMatch(licences, /^(?:hono|@hono\/node-server|express|body-parser|cors)@/m);
    writeFileSync(join(directory, 'package.json'), '{"name":"joltsms-install-check","private":true}');
    npm(['install', '--ignore-scripts', '--omit=dev', '--no-fund', '--no-audit',
      '--registry=https://registry.npmjs.org', join(directory, packed.filename)], directory);
    const packageRoot = join(directory, 'node_modules/@joltsms/mcp-server');
    // Nothing else is installed: the customer runs exactly the tested bundle.
    assert.deepEqual(readdirSync(join(directory, 'node_modules')).filter(name => !name.startsWith('.')), ['@joltsms']);
    assert.deepEqual(readdirSync(join(directory, 'node_modules/@joltsms')), ['mcp-server']);
    assert.ok(!existsSync(join(packageRoot, 'node_modules')));
    assert.deepEqual(readFileSync(join(packageRoot, 'dist/server.js')), readFileSync(join(root, 'dist/server.js')));
    for (const name of ['mcp-server', 'joltsms-mcp']) {
      await checkProtocol({ command: join(directory, 'node_modules/.bin', name), version: manifest.version });
    }
    const installed = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
    assert.equal(installed.engines.node, manifest.engines.node);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
