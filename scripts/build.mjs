// Bundles the server into one self-contained file and records the licences of
// every third-party package inside it.
import { build } from 'esbuild';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const outfile = join(root, 'dist/server.js');

rmSync(join(root, 'dist'), { recursive: true, force: true });

const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/server.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  legalComments: 'none',
  metafile: true,
  logLevel: 'warning',
  // Bundled CommonJS packages load Node built-ins through require().
  banner: { js: "import { createRequire as __createRequire } from 'node:module';\nconst require = __createRequire(import.meta.url);" },
});

function packageRoot(file) {
  let directory = dirname(resolve(root, file));
  while (directory.startsWith(root) && directory !== root) {
    const manifestPath = join(directory, 'package.json');
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      if (manifest.name && manifest.version) return { directory, manifest };
    }
    directory = dirname(directory);
  }
  throw new Error(`No package found for bundled file ${file}`);
}

const packages = new Map();
for (const input of Object.keys(result.metafile.inputs)) {
  if (!input.includes('node_modules/')) continue;
  const { directory, manifest } = packageRoot(input);
  packages.set(`${manifest.name}@${manifest.version}`, { directory, manifest });
}

const sections = [...packages.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, { directory, manifest }]) => {
  const licenceFile = readdirSync(directory).find(name => /^(licen[cs]e|copying)(\.|$)/i.test(name));
  if (!manifest.license) throw new Error(`${id} declares no licence`);
  const text = licenceFile ? readFileSync(join(directory, licenceFile), 'utf8').trim() : '(No licence file is included in the package.)';
  return `${id}\nLicence: ${manifest.license}\n\n${text}\n`;
});

writeFileSync(join(root, 'THIRD_PARTY_LICENSES'),
  `This package's dist/server.js bundles the following third-party packages.\n\n${'-'.repeat(72)}\n${sections.join(`\n${'-'.repeat(72)}\n`)}`);

const bytes = result.metafile.outputs['dist/server.js'].bytes;
console.log(`dist/server.js ${(bytes / 1024).toFixed(0)} kB, ${packages.size} bundled packages`);
