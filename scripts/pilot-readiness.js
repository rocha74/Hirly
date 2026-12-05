'use strict';
const fs = require('node:fs');
const path = require('node:path');
const fingerprint = require('./source-fingerprint');
const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);
const read = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};
const configuration = read('pilot.config.json') || {};
const verification = read('reports/local-verification.json');
const blockers = [],
  ownerDeclarations = [];
if (
  !verification?.complete ||
  !verification?.includesEmulators ||
  verification.sourceFingerprint !== fingerprint()
)
  blockers.push('Executar a verificação completa da versão atual: pnpm verify:pilot.');
for (const key of [
  'responsibleName',
  'supportEmail',
  'privacyEmail',
  'firebaseProjectId',
  'expoAccount',
  'easProjectId',
])
  if (typeof configuration[key] !== 'string' || !configuration[key].trim())
    blockers.push(`Informar ${key} em pilot.config.json.`);
for (const key of ['privacyUrl', 'supportUrl', 'accountDeletionUrl']) {
  try {
    const url = new URL(configuration[key]);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      /localhost|example\.|\.invalid$/.test(url.hostname)
    )
      throw new Error();
  } catch {
    blockers.push(`Informar uma URL HTTPS real para ${key}.`);
  }
}
for (const file of [
  'docs/TERMOS-DE-USO.md',
  'docs/POLITICA-PRIVACIDADE.md',
  'src/constants/legalDocuments.ts',
])
  if (/PREENCHIMENTO MANUAL OBRIGATORIO/.test(fs.readFileSync(file, 'utf8')))
    blockers.push(`Completar e revisar ${file}.`);
const confirmations = configuration.manualConfirmation || {};
for (const key of [
  'legalReviewed',
  'publicPagesPublished',
  'firebaseDeployedAndSmokeTested',
  'iosDeviceTested',
  'androidDeviceTested',
  'deletionFenceValidated',
  'monitoringAndCostLimitsConfigured',
]) {
  if (confirmations[key] !== true)
    blockers.push(`Concluir e registrar a etapa operacional: ${key}.`);
  else ownerDeclarations.push(key);
}
if (!Number.isInteger(confirmations.curatedJobsCount) || confirmations.curatedJobsCount < 10)
  blockers.push('Revisar e publicar pelo menos 10 vagas atuais antes de convidar candidatos.');
const report = {
  checkedAt: new Date().toISOString(),
  localVerificationPassed:
    !!verification?.complete && verification.sourceFingerprint === fingerprint(),
  blockers,
  ownerDeclarations,
  note: 'As confirmações operacionais são declarações do responsável. O script não verifica contas externas nem certifica segurança, conformidade ou aprovação das lojas.',
};
fs.mkdirSync('reports', { recursive: true });
fs.writeFileSync('reports/pilot-readiness.json', JSON.stringify(report, null, 2));
console.log(`Piloto: ${blockers.length ? 'PENDENTE' : 'etapas locais e declarações preenchidas'}`);
blockers.forEach((item) => console.log(`- ${item}`));
console.log(report.note);
if (blockers.length) process.exitCode = 2;
