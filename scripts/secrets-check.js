#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = process.cwd();
const HISTORY_MODE = process.argv.includes('--history');
const MAX_FILE_BYTES = 1024 * 1024;

const SKIP_DIRS = new Set([
  '.git',
  '.expo',
  '.expo-shared',
  '.firebase',
  'node_modules',
  'dist',
  'build',
  'web-build',
  'coverage',
  '__MACOSX',
]);

const SKIP_EXTENSIONS = new Set([
  '.gif', '.ico', '.jpeg', '.jpg', '.lock', '.pdf', '.png', '.pptx', '.svg',
  '.ttf', '.woff', '.woff2', '.xlsx', '.zip', '.docx',
]);

const PATTERNS = [
  {
    name: 'private-key-block',
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  },
  {
    name: 'service-account-json',
    regex: /"type"\s*:\s*"service_account"|"private_key_id"\s*:/,
  },
  {
    name: 'provider-secret-token',
    regex: /\b(?:sk-ant-|sk-proj-|ghp_|github_pat_|xox[baprs]-)[A-Za-z0-9_-]{12,}/,
  },
  {
    name: 'aws-access-key',
    regex: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  },
  {
    name: 'bearer-token',
    regex: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/i,
  },
  {
    name: 'jwt-token',
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  },
  {
    name: 'high-risk-secret-assignment',
    regex: /\b(?:ANTHROPIC_API_KEY|OPENAI_API_KEY|CLIENT_SECRET|PRIVATE_KEY|ACCESS_TOKEN|REFRESH_TOKEN|AUTH_TOKEN|SERVICE_ACCOUNT_KEY|PASSWORD)\b\s*(?:=|:)\s*["']?([^\s"'#]{8,})/i,
    capture: 1,
  },
];

const isPlaceholder = (value) =>
  /^(?:example|placeholder|changeme|replace[_-]?me|your[_-]|xxx+|<|\$\{|defineSecret\(|process\.env)/i.test(value);

const shouldSkipPath = (relativePath) => {
  const normalized = relativePath.split(path.sep).join('/');
  if (normalized === 'scripts/secrets-check.js') return true;
  const parts = normalized.split('/');
  if (parts.some((part) => SKIP_DIRS.has(part))) return true;
  return SKIP_EXTENSIONS.has(path.extname(normalized).toLowerCase());
};

const scanText = (content, relativePath, source) => {
  const findings = [];
  const lines = content.split(/\r?\n/);
  lines.forEach((line, index) => {
    PATTERNS.forEach((pattern) => {
      const match = line.match(pattern.regex);
      if (!match) return;
      if (pattern.capture && isPlaceholder(match[pattern.capture] || '')) return;
      findings.push({ source, relativePath, line: index + 1, pattern: pattern.name });
    });
  });
  return findings;
};

const readTextBuffer = (buffer) => {
  if (buffer.includes(0)) return null;
  return buffer.toString('utf8');
};

const scanWorkingTree = () => {
  const findings = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolutePath = path.join(directory, entry.name);
      const relativePath = path.relative(ROOT, absolutePath);
      if (shouldSkipPath(relativePath)) continue;
      if (entry.isDirectory()) {
        walk(absolutePath);
        continue;
      }
      if (!entry.isFile() || fs.statSync(absolutePath).size > MAX_FILE_BYTES) continue;
      const content = readTextBuffer(fs.readFileSync(absolutePath));
      if (content !== null) findings.push(...scanText(content, relativePath, 'working-tree'));
    }
  };
  walk(ROOT);
  return findings;
};

const scanHistory = () => {
  const findings = [];
  const objects = execFileSync(
    'git',
    ['rev-list', '--objects', 'HEAD', '--branches', '--tags', '--remotes'],
    {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    },
  ).split(/\r?\n/);

  const seen = new Set();
  for (const objectLine of objects) {
    const separator = objectLine.indexOf(' ');
    if (separator < 0) continue;
    const objectId = objectLine.slice(0, separator);
    const relativePath = objectLine.slice(separator + 1);
    if (!relativePath || seen.has(objectId) || shouldSkipPath(relativePath)) continue;
    seen.add(objectId);
    try {
      const type = execFileSync('git', ['cat-file', '-t', objectId], { cwd: ROOT, encoding: 'utf8' }).trim();
      if (type !== 'blob') continue;
      const size = Number(execFileSync('git', ['cat-file', '-s', objectId], { cwd: ROOT, encoding: 'utf8' }).trim());
      if (!Number.isFinite(size) || size > MAX_FILE_BYTES) continue;
      const buffer = execFileSync('git', ['cat-file', '-p', objectId], {
        cwd: ROOT,
        encoding: 'buffer',
        maxBuffer: MAX_FILE_BYTES + 1024,
      });
      const content = readTextBuffer(buffer);
      if (content !== null) findings.push(...scanText(content, relativePath, 'git-history'));
    } catch {
      throw new Error('GIT_HISTORY_OBJECT_UNREADABLE');
    }
  }
  return findings;
};

let findings;
try {
  findings = HISTORY_MODE ? scanHistory() : scanWorkingTree();
} catch (error) {
  console.error(`secrets:check falhou sem expor conteudo: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
  process.exit(2);
}

if (findings.length > 0) {
  console.error('Padroes suspeitos encontrados; valores foram ocultados:');
  for (const finding of findings) {
    console.error(`- ${finding.source}:${finding.relativePath}:${finding.line} [${finding.pattern}]`);
  }
  process.exit(1);
}

console.log(`Nenhum padrao de segredo encontrado em ${HISTORY_MODE ? 'objetos do historico Git' : 'arquivos locais analisados'}.`);
