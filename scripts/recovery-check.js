'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const roots = ['src', 'functions', 'scripts', 'tests'];
const files = [];
function walk(directory) {
  for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
    if (['node_modules', '.git', '.cache'].includes(item.name)) continue;
    const target = path.join(directory, item.name);
    if (item.isDirectory()) walk(target);
    else if (/\.(?:[cm]?js|tsx?)$/.test(item.name)) files.push(target);
  }
}
roots.forEach((root) => walk(path.join(ROOT, root)));
for (const name of ['App.tsx', 'index.ts', 'app.config.js', 'metro.config.js'])
  files.push(path.join(ROOT, name));
const unresolved = [];
function resolves(base) {
  return ['', '.ts', '.tsx', '.js', '.cjs', '.json', '/index.ts', '/index.tsx', '/index.js'].some(
    (extension) => {
      try {
        return fs.statSync(base + extension).isFile();
      } catch {
        return false;
      }
    },
  );
}
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(
    /(?:from\s*|require\s*\(\s*|import\s*\(\s*)['"](\.[^'"]+)['"]/g,
  ))
    if (!resolves(path.resolve(path.dirname(file), match[1])))
      unresolved.push({ file: path.relative(ROOT, file), dependency: match[1] });
}
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')).expo;
for (const asset of [
  config.icon,
  config.splash?.image,
  config.android?.adaptiveIcon?.foregroundImage,
  config.web?.favicon,
].filter(Boolean))
  if (!fs.existsSync(path.resolve(ROOT, asset)))
    unresolved.push({ file: 'app.json', dependency: asset });
fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
fs.writeFileSync(
  path.join(ROOT, 'reports/source-integrity.json'),
  JSON.stringify(
    {
      checkedAt: new Date().toISOString(),
      checkedFiles: files.length,
      excluded: [
        'recovery (originals)',
        'website (original source missing)',
        'dependencies and generated bundles',
      ],
      unresolved,
    },
    null,
    2,
  ),
);
if (unresolved.length) {
  console.error(
    `Integridade: ${unresolved.length} referência(s) ausente(s). Consulte reports/source-integrity.json.`,
  );
  process.exitCode = 1;
} else
  console.log(
    `Integridade: ${files.length} arquivos ativos conferidos, nenhuma referência local ausente.`,
  );
