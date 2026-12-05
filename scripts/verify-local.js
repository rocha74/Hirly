'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const sourceFingerprint = require('./source-fingerprint');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
fs.mkdirSync('reports', { recursive: true });
const withEmulators = process.argv.includes('--emulators');
const testFiles = (directory) =>
  fs
    .readdirSync(directory)
    .filter((name) => /^[A-Za-z0-9_.-]+\.test\.(?:js|cjs)$/.test(name))
    .sort()
    .map((name) => `${directory}/${name}`);
const checks = [
  ['legal', ['scripts/build-legal.js']],
  ['shared', ['scripts/build-shared.js']],
  ['integrity', ['scripts/recovery-check.js']],
  ['secrets', ['scripts/secrets-check.js']],
  ['typescript', ['node_modules/typescript/bin/tsc', '--noEmit']],
  [
    'lint',
    [
      'node_modules/eslint/bin/eslint.js',
      'src',
      'App.tsx',
      'index.ts',
      'functions/shared',
      'scripts',
      '--format',
      'json',
      '--output-file',
      'reports/lint.json',
    ],
  ],
  [
    'jest',
    [
      'node_modules/jest/bin/jest.js',
      '--runInBand',
      '--cacheDirectory',
      '.cache/jest',
      '--json',
      '--outputFile',
      'reports/jest-recovery.json',
    ],
  ],
  [
    'domain',
    [
      'node_modules/tsx/dist/cli.mjs',
      '--test',
      '--test-reporter=tap',
      ...[
        'match-score',
        'onboarding-flow',
        'application-flow',
        'deep-links',
        'analytics-privacy',
      ].map((name) => `tests/${name}.test.ts`),
    ],
  ],
  ['backend', ['--test', '--test-reporter=tap', ...testFiles('functions/test')]],
  ['jobs', ['scripts/jobs-audit.js']],
  [
    'exports',
    [
      'node_modules/expo/bin/cli',
      'export',
      '--platform',
      'web',
      '--platform',
      'android',
      '--platform',
      'ios',
      '--output-dir',
      'dist-pilot',
      '--max-workers',
      '1',
    ],
  ],
];
const env = { ...process.env, CI: 'true', EXPO_OFFLINE: '1' };
if (withEmulators) {
  const portable = path.join(ROOT, '.cache/java21');
  if (!env.JAVA_HOME && fs.existsSync(portable)) {
    const directory = fs
      .readdirSync(portable)
      .find((name) => fs.existsSync(path.join(portable, name, 'bin/java.exe')));
    if (directory) {
      env.JAVA_HOME = path.join(portable, directory);
      const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'PATH';
      env[pathKey] = `${env.JAVA_HOME}/bin${path.delimiter}${env[pathKey] || ''}`;
    }
  }
  env.FIREBASE_EMULATORS_PATH = path.join(ROOT, '.cache/firebase-emulators');
  checks.push([
    'emulators',
    [
      'node_modules/firebase-tools/lib/bin/firebase.js',
      'emulators:exec',
      '--project',
      'demo-hirly-rules',
      '--only',
      'auth,firestore,storage',
      `"${process.execPath}" --test --test-reporter=tap --test-concurrency=1 ${testFiles('tests/rules').join(' ')}`,
    ],
  ]);
}
const results = [];
for (const [name, args] of checks) {
  console.log(`Verificando ${name}...`);
  const started = Date.now();
  const run = spawnSync(process.execPath, args, {
    cwd: ROOT,
    env,
    encoding: 'utf8',
    timeout: 600000,
    maxBuffer: 20 * 1024 * 1024,
    windowsHide: true,
  });
  const output = `${run.stdout || ''}\n${run.stderr || ''}${run.error ? `\n${run.error.message}` : ''}`;
  fs.writeFileSync(`reports/verify-${name}.txt`, output);
  results.push({
    name,
    passed: run.status === 0 && !run.error,
    exitCode: run.status,
    durationMs: Date.now() - started,
    log: `reports/verify-${name}.txt`,
  });
  console.log(`${run.status === 0 ? 'OK' : 'FALHOU'} ${name}`);
  if (run.status !== 0) {
    console.log(output.slice(-6000));
    break;
  }
}
const report = {
  checkedAt: new Date().toISOString(),
  node: process.version,
  sourceFingerprint: sourceFingerprint(),
  includesEmulators: withEmulators,
  complete: results.length === checks.length && results.every((check) => check.passed),
  checks: results,
};
fs.writeFileSync('reports/local-verification.json', JSON.stringify(report, null, 2));
console.log(
  `Relatório: reports/local-verification.json. Publicação e testes em aparelhos não são certificados por esta verificação.`,
);
if (!report.complete) process.exitCode = 1;
