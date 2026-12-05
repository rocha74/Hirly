'use strict';
const path = require('node:path');
require('esbuild').buildSync({
  entryPoints: [path.join(__dirname, '../src/utils/matchScore.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  outfile: path.join(__dirname, '../functions/shared/matchScore.js'),
});
console.log('Match compartilhado gerado a partir da implementação TypeScript.');
