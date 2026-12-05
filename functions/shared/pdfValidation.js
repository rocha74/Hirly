'use strict';
const { Worker } = require('node:worker_threads');
const { HttpsError } = require('firebase-functions/v2/https');
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const validatePdf = async (input) => {
  const bytes = Buffer.from(input);
  if (
    !bytes.length ||
    bytes.length > MAX_PDF_BYTES ||
    !bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))
  ) {
    throw new HttpsError('invalid-argument', 'PDF_INVALID');
  }
  return new Promise((resolve, reject) => {
    const worker = new Worker(require.resolve('./pdfValidationWorker'), {
      workerData: bytes,
      resourceLimits: { maxOldGenerationSizeMb: 128, stackSizeMb: 4 },
    });
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      if (error) reject(new HttpsError('invalid-argument', 'PDF_INVALID_OR_UNSUPPORTED'));
      else resolve(result);
    };
    const timer = setTimeout(() => finish(true), 8000);
    worker.once('message', (message) => finish(!message.success, message.data));
    worker.once('error', () => finish(true));
    worker.once('exit', () => {
      if (!settled) finish(true);
    });
  });
};
module.exports = { MAX_PDF_BYTES, validatePdf };
