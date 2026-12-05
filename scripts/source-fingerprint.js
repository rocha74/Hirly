'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
module.exports = () => {
  const files = [];
  const walk = (directory) => {
    if (!fs.existsSync(directory)) return;
    for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
      if (['node_modules', '.cache', '.git'].includes(item.name)) continue;
      const target = path.join(directory, item.name);
      if (item.isDirectory()) walk(target);
      else if (/\.(?:js|cjs|ts|tsx|json|rules)$/.test(item.name)) files.push(target);
    }
  };
  for (const name of ['src', 'functions', 'scripts', 'tests']) walk(path.join(ROOT, name));
  for (const name of [
    'App.tsx',
    'index.ts',
    'package.json',
    'pnpm-lock.yaml',
    'pnpm-workspace.yaml',
    'app.json',
    'app.config.js',
    'eas.json',
    'firebase.json',
    'firestore.rules',
    'firestore.indexes.json',
    'storage.rules',
    'babel.config.js',
    'metro.config.js',
    'tsconfig.json',
    'jest.config.js',
    'eslint.config.js',
  ])
    files.push(path.join(ROOT, name));
  const hash = createHash('sha256');
  for (const file of [...new Set(files)].sort()) {
    hash.update(path.relative(ROOT, file).replace(/\\/g, '/'));
    hash.update(fs.readFileSync(file));
  }
  return hash.digest('hex');
};
