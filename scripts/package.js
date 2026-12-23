// Builds the store uploads from one source tree:
//   dist/hard-reload-all-tabs-chrome-<version>.zip   (Chrome and Edge)
//   dist/hard-reload-all-tabs-firefox-<version>.zip
// Only the files listed here are shipped, so tests and notes can never slip in.
//
// With --dev it only writes manifest.json, so this folder can be loaded unpacked
// in Chrome or Edge.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { encodeZip } from './lib-binary.js';

const SHIPPED = [
  'manifest.json', 'background.js', 'ui.css',
  'popup.html', 'popup.css', 'popup.js',
  'options.html', 'options.css', 'options.js',
  'permission.html', 'permission.js',
  'lib', 'icons', '_locales', 'LICENSE'
];
const COMPAT = 'firefox-compat.js';
const POPUP_SCRIPT = '<script type="module" src="popup.js"></script>';

const root = fileURLToPath(new URL('../', import.meta.url));

/** The popup has no manifest entry for extra scripts, so Firefox's copy gets one. */
function withCompat(html) {
  if (!html.includes(POPUP_SCRIPT)) throw new Error('popup.html: script tag not found');
  return html.replace(POPUP_SCRIPT, `<script type="module" src="${COMPAT}"></script>\n  ${POPUP_SCRIPT}`);
}

function collect(path) {
  if (path === 'manifest.json') return [path]; // comes from manifest.<browser>.json
  if (!statSync(root + path).isDirectory()) return [path];
  return readdirSync(root + path).sort().flatMap((entry) => collect(`${path}/${entry}`));
}

/** [{name, data}] for one browser: "chrome" or "firefox". */
export function packageFiles(browser) {
  const shipped = browser === 'firefox' ? [...SHIPPED, COMPAT] : SHIPPED;
  return shipped.flatMap(collect).map((name) => {
    const source = name === 'manifest.json' ? `manifest.${browser}.json` : name;
    let data = readFileSync(root + source);
    if (browser === 'firefox' && name === 'popup.html') data = Buffer.from(withCompat(data.toString('utf8')));
    return { name, data };
  });
}

function build(browser) {
  const files = packageFiles(browser);
  const { version } = JSON.parse(files[0].data);
  const zip = encodeZip(files);
  const out = `dist/hard-reload-all-tabs-${browser}-${version}.zip`;
  writeFileSync(root + out, zip);
  console.log(`${out}  (${files.length} files, ${(zip.length / 1024).toFixed(1)} KB)`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--dev')) {
    copyFileSync(`${root}manifest.chrome.json`, `${root}manifest.json`);
    console.log('manifest.json written. Load this folder unpacked in Chrome or Edge.');
  } else {
    mkdirSync(`${root}dist`, { recursive: true });
    build('chrome');
    build('firefox');
    if (readFileSync(`${root}lib/config.js`, 'utf8').includes('YOUR_NAME')) {
      console.log('\nWARNING: set FEEDBACK_URL in lib/config.js before you publish, then package again.');
    }
  }
}
