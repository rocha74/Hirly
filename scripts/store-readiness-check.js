#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const failures = [];
const confirmations = [];
const manual = [];

const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), 'utf8'));
const readText = (relativePath) => fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
const check = (condition, success, failure) => {
  if (condition) confirmations.push(success);
  else failures.push(failure);
};

const app = readJson('app.json').expo;
const eas = readJson('eas.json');
const metadata = readJson('store/metadata/pt-BR.json');
const packageJson = readJson('package.json');
const icon = fs.readFileSync(path.join(ROOT, app.icon));

check(app.ios?.bundleIdentifier === 'com.hirly.app', 'Bundle ID iOS definido.', 'Bundle ID iOS ausente ou inesperado.');
check(app.android?.package === 'com.hirly.app', 'Package Android definido.', 'Package Android ausente ou inesperado.');
check(/^\d+\.\d+\.\d+$/.test(app.version), 'Versao publica valida.', 'expo.version deve usar semver X.Y.Z.');
check(/^\d+$/.test(app.ios?.buildNumber || ''), 'Build number iOS valido.', 'ios.buildNumber deve ser numerico.');
check(Number.isInteger(app.android?.versionCode) && app.android.versionCode > 0, 'Version code Android valido.', 'android.versionCode deve ser inteiro positivo.');
check(app.ios?.infoPlist?.ITSAppUsesNonExemptEncryption === false, 'Declaracao de criptografia configurada.', 'Definir ITSAppUsesNonExemptEncryption.');
check(/^[~^]?54\./.test(packageJson.dependencies?.expo || ''), 'Expo SDK 54 detectado (target Android API 36).', 'Confirmar SDK Expo compativel com Android API 36.');
check(!/^[~^]?4\./.test(packageJson.dependencies?.['react-native-reanimated'] || '') || app.newArchEnabled === true, 'Arquitetura nativa compativel com Reanimated.', 'Reanimated 4 exige newArchEnabled=true; builds nativos falhariam.');
check(eas.build?.production?.ios?.image === 'latest', 'Build iOS de loja usa imagem EAS atual.', 'Perfil production iOS deve usar imagem compativel com Xcode 26+.');
check(eas.build?.production?.android?.buildType === 'app-bundle', 'Build Android de loja gera AAB.', 'Perfil production Android deve gerar app-bundle.');
check(eas.submit?.production?.android?.track === 'alpha' && eas.submit?.production?.android?.releaseStatus === 'draft', 'Submissao Android fica em closed testing e rascunho.', 'Submissao Android deve permanecer em alpha/draft no beta fechado.');

// PNG IHDR: largura em 16, altura em 20 e color type em 25.
const width = icon.readUInt32BE(16);
const height = icon.readUInt32BE(20);
const colorType = icon[25];
check(width === 1024 && height === 1024, 'Icone principal tem 1024x1024.', 'Icone principal deve ter 1024x1024.');
check(colorType !== 4 && colorType !== 6, 'Icone principal nao possui canal alfa.', 'Icone principal iOS nao pode ter canal alfa.');

check(metadata.apple.subtitle.length <= 30, 'Subtitle Apple dentro do limite.', 'Subtitle Apple excede 30 caracteres.');
check(metadata.apple.promotionalText.length <= 170, 'Texto promocional Apple dentro do limite.', 'Texto promocional Apple excede 170 caracteres.');
check(metadata.apple.keywords.length <= 100, 'Keywords Apple dentro do limite.', 'Keywords Apple excedem 100 caracteres.');
check(metadata.google.title.length <= 30, 'Titulo Google dentro do limite.', 'Titulo Google excede 30 caracteres.');
check(metadata.google.shortDescription.length <= 80, 'Descricao curta Google dentro do limite.', 'Descricao curta Google excede 80 caracteres.');

for (const page of ['website/privacidade.html', 'website/suporte.html', 'website/excluir-conta.html']) {
  check(fs.existsSync(path.join(ROOT, page)), `${page} existe.`, `${page} nao existe.`);
}

const clientConsent = readText('src/constants/legal.ts');
const backendConsent = readText('functions/ai/handler.js');
const version = clientConsent.match(/CV_AI_CONSENT_VERSION = '([^']+)'/)?.[1];
check(Boolean(version) && backendConsent.includes(`CV_AI_CONSENT_VERSION = '${version}'`), 'Consentimento de CV usa a mesma versao no app e backend.', 'Versoes de consentimento de CV divergentes.');
check(clientConsent.includes("CV_AI_PROVIDER = 'Anthropic'") && backendConsent.includes("CV_AI_PROVIDER = 'Anthropic'"), 'Provedor de IA declarado de forma consistente.', 'Provedor de IA divergente entre app e backend.');

manual.push(
  'aprovar e publicar Termos/Privacidade com identidade e canais reais',
  'preencher formularios App Privacy e Data safety conforme docs/STORE-SUBMISSION-BETA.md',
  'fornecer conta de revisao e instrucoes no App Store Connect/Play Console',
  'gerar screenshots em aparelhos e builds assinados',
  'confirmar classificacao etaria e publico-alvo',
  'obter Apple Team ID e fingerprints Android para os arquivos de associacao',
  'validar Xcode 26+ e target API 36 no artefato final',
);

console.log('Store readiness - validacoes locais');
for (const item of confirmations) console.log(`OK  ${item}`);
for (const item of failures) console.error(`ERRO  ${item}`);
console.log('\nPendencias externas/manuais (nao podem ser aprovadas pelo script):');
for (const item of manual) console.log(`- ${item}`);

if (failures.length) process.exit(1);
console.log('\nPreparacao estrutural local aprovada; isto nao equivale a aprovacao das lojas.');
