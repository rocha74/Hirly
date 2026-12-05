#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { auditJobs } = require('../functions/shared/jobPipeline');

const ROOT = path.resolve(__dirname, '..');
const REPORT_DIR = path.join(ROOT, 'reports');
const LIST_FIELDS = new Set(['skills', 'requiredSkills', 'differentials', 'benefits', 'affirmativeFor']);

const parseCsvRows = (text) => {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"' && quoted && next === '"') { cell += '"'; index += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1;
      row.push(cell); cell = '';
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
};

const parseBoolean = (value) => {
  const normalized = String(value).trim().toLowerCase();
  if (['true', 'sim', '1'].includes(normalized)) return true;
  if (['false', 'não', 'nao', '0'].includes(normalized)) return false;
  return value;
};

const readCsv = (file) => {
  const [headers, ...rows] = parseCsvRows(fs.readFileSync(file, 'utf8'));
  return rows.map((cells) => Object.fromEntries(headers.map((header, index) => {
    const raw = (cells[index] ?? '').trim();
    if (LIST_FIELDS.has(header)) return [header, raw ? raw.split('|').map((item) => item.trim()).filter(Boolean) : []];
    if (['salaryMin', 'salaryMax'].includes(header)) return [header, raw ? Number(raw) : undefined];
    if (['salaryDisclosed', 'isActive'].includes(header)) return [header, parseBoolean(raw)];
    return [header, raw || undefined];
  })));
};

const readInput = (file) => {
  const extension = path.extname(file).toLowerCase();
  if (extension === '.csv') return readCsv(file);
  if (extension === '.json') {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed : [parsed];
  }
  throw new Error(`Formato não suportado: ${extension}`);
};

const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

const main = () => {
  const provided = process.argv.slice(2).filter((value) => !value.startsWith('--'));
  const dataFiles = fs.readdirSync(path.join(ROOT, 'data'))
    .filter((name) => /\.(json|csv)$/i.test(name));
  const jsonStems = new Set(dataFiles
    .filter((name) => /\.json$/i.test(name))
    .map((name) => name.replace(/\.json$/i, '')));
  const files = provided.length > 0
    ? provided.map((file) => path.resolve(file))
    : dataFiles
      // CSV e JSON com o mesmo nome-base sao duas representacoes do mesmo lote.
      // No modo padrao, preferir JSON evita contar o espelho como 75 duplicatas.
      .filter((name) => !/\.csv$/i.test(name) || !jsonStems.has(name.replace(/\.csv$/i, '')))
      .map((name) => path.join(ROOT, 'data', name));

  const entries = files.flatMap((file) => readInput(file).map((job, sourceIndex) => ({
    sourceFile: path.relative(ROOT, file),
    sourceIndex,
    job: { ...job, workMode: job.workMode ?? job.type },
  })));
  const results = auditJobs(entries);
  const issueRows = results.flatMap((result) => result.issues.map((item) => ({
    sourceFile: result.sourceFile,
    sourceIndex: result.sourceIndex,
    stableId: result.stableId,
    qualityScore: result.qualityScore,
    curationStatus: result.curationStatus,
    title: result.job.title ?? '',
    company: result.job.company ?? '',
    ...item,
  })));

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, 'jobs-audit.json'), JSON.stringify({
    generatedAt: new Date().toISOString(),
    files: files.map((file) => path.relative(ROOT, file)),
    totalJobs: results.length,
    totalIssues: issueRows.length,
    results,
  }, null, 2));

  const columns = ['sourceFile', 'sourceIndex', 'stableId', 'qualityScore', 'curationStatus', 'severity', 'code', 'field', 'message', 'title', 'company'];
  const csv = [columns.join(','), ...issueRows.map((row) => columns.map((column) => csvCell(row[column])).join(','))].join('\n');
  fs.writeFileSync(path.join(REPORT_DIR, 'jobs-audit.csv'), `${csv}\n`);

  const counts = issueRows.reduce((acc, item) => {
    acc[item.severity] = (acc[item.severity] || 0) + 1;
    acc.codes[item.code] = (acc.codes[item.code] || 0) + 1;
    return acc;
  }, { warning: 0, error: 0, critical: 0, codes: {} });
  const topCodes = Object.entries(counts.codes).sort((a, b) => b[1] - a[1]).slice(0, 8);
  console.log(`Vagas auditadas: ${results.length}`);
  console.log(`Problemas: ${issueRows.length} | críticos=${counts.critical} erros=${counts.error} avisos=${counts.warning}`);
  for (const [code, count] of topCodes) console.log(`- ${code}: ${count}`);
  console.log('Relatórios: reports/jobs-audit.json e reports/jobs-audit.csv');
};

try {
  main();
} catch (error) {
  console.error(`Auditoria falhou: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
  process.exitCode = 1;
}
