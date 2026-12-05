#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { prepareImportedJob, stableJobId } = require('../functions/shared/jobPipeline');

const input = process.argv[2];
const output = process.argv[3];
if (!input || !output) {
  console.error('Uso: node scripts/curateVagas.js <entrada.json> <saida.json>');
  process.exit(1);
}

try {
  const parsed = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'));
  const jobs = Array.isArray(parsed) ? parsed : [parsed];
  const curated = jobs.map((raw) => {
    const job = prepareImportedJob(raw);
    return { id: stableJobId(job), ...job };
  });
  fs.writeFileSync(path.resolve(output), JSON.stringify(curated, null, 2));
  const counts = curated.reduce((result, job) => {
    result[job.curationStatus] = (result[job.curationStatus] || 0) + 1;
    return result;
  }, {});
  console.log(`Curadas: ${curated.length}`);
  console.log(`approved=${counts.approved || 0} needs_review=${counts.needs_review || 0} rejected=${counts.rejected || 0}`);
  console.log('Todas foram mantidas como draft/inativas até revisão administrativa.');
} catch (error) {
  console.error(`Curadoria falhou: ${error instanceof Error ? error.message : 'erro desconhecido'}`);
  process.exitCode = 1;
}
