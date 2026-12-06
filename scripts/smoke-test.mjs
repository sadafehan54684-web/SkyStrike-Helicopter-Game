import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = (message) => { console.error(`FAIL: ${message}`); process.exitCode = 1; };
const pass = (message) => console.log(`PASS: ${message}`);

// Parse every shipped JSON data file.
const dataDir = path.join(root, 'src/data');
const json = {};
for (const file of fs.readdirSync(dataDir).filter((f) => f.endsWith('.json'))) {
  try { json[file] = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8')); }
  catch (e) { fail(`${file} is invalid JSON: ${e.message}`); }
}
if (Object.keys(json).length) pass(`Parsed ${Object.keys(json).length} JSON data files`);

// Cross-check mission references against unit/environment data.
const units = new Set((json['units.json'] ?? []).map((x) => x.id));
const envs = new Set((json['environments.json'] ?? []).map((x) => x.id));
for (const mission of json['missions.json'] ?? []) {
  if (!envs.has(mission.environment)) fail(`Mission ${mission.id} references missing environment ${mission.environment}`);
  for (const entry of mission.units ?? []) if (!units.has(entry.unit)) fail(`Mission ${mission.id} references missing unit ${entry.unit}`);
}
if (!process.exitCode) pass('Mission unit/environment references are valid');

// Parse all project JavaScript files without needing installed dependencies.
const jsFiles = [];
function walk(dir) { for (const item of fs.readdirSync(dir, { withFileTypes: true })) { const full = path.join(dir, item.name); if (item.isDirectory() && item.name !== 'node_modules') walk(full); else if (item.isFile() && full.endsWith('.js')) jsFiles.push(full); } }
walk(path.join(root, 'src'));
for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) fail(`${path.relative(root, file)} syntax error: ${result.stderr.trim()}`);
}
if (jsFiles.length && !process.exitCode) pass(`JavaScript syntax checked (${jsFiles.length} files)`);

// Ensure all static DOM IDs referenced by the runtime exist in index.html.
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const game = fs.readFileSync(path.join(root, 'src/core/game.js'), 'utf8');
const required = [...game.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]);
for (const id of new Set(required)) if (!ids.has(id)) fail(`Runtime expects missing HTML id: ${id}`);
if (!process.exitCode) pass('Runtime HTML element references are present');

// Confirm Android build workflow and key app entry points exist.
for (const file of ['.github/workflows/build-apk.yml', 'capacitor.config.json', 'index.html', 'src/main.js']) {
  if (!fs.existsSync(path.join(root, file))) fail(`Missing required project file: ${file}`);
}
if (!process.exitCode) pass('Android workflow and app entry points are present');
if (!process.exitCode) console.log('\nSkyStrike project smoke tests passed.');
