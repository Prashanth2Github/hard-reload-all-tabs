// Builds the Web Store upload: dist/hard-reload-all-tabs-<version>.zip
// Only the files listed here are shipped, so tests and notes can never slip in.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { encodeZip } from './lib-binary.js';

const SHIPPED = [
  'manifest.json', 'background.js', 'ui.css',
  'popup.html', 'popup.css', 'popup.js',
  'options.html', 'options.css', 'options.js',
  'permission.html', 'permission.js',
  'lib', 'icons', '_locales', 'LICENSE'
];

const root = fileURLToPath(new URL('../', import.meta.url));

function collect(path) {
  if (!statSync(root + path).isDirectory()) return [path];
  return readdirSync(root + path).sort().flatMap((entry) => collect(`${path}/${entry}`));
}

const names = SHIPPED.flatMap(collect);
const { version } = JSON.parse(readFileSync(`${root}manifest.json`, 'utf8'));
const zip = encodeZip(names.map((name) => ({ name, data: readFileSync(root + name) })));

mkdirSync(`${root}dist`, { recursive: true });
const out = `dist/hard-reload-all-tabs-${version}.zip`;
writeFileSync(root + out, zip);

for (const name of names) console.log('  ' + name);
console.log(`\n${out}  (${names.length} files, ${(zip.length / 1024).toFixed(1)} KB)`);
if (readFileSync(`${root}lib/config.js`, 'utf8').includes('YOUR_NAME')) {
  console.log('\nWARNING: set FEEDBACK_URL in lib/config.js before you publish, then package again.');
}
