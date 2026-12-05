'use strict';
const { workerData, parentPort } = require('node:worker_threads');
const { createHash } = require('node:crypto');
const { PDFDocument, PDFName, PDFDict, PDFArray } = require('pdf-lib');
(async () => {
  try {
    const bytes = Buffer.from(workerData);
    const pdf = await PDFDocument.load(bytes, {
      ignoreEncryption: false,
      throwOnInvalidObject: true,
    });
    const pages = pdf.getPageCount();
    if (pdf.isEncrypted || pages < 1 || pages > 200) throw new Error('unsupported');
    const forbidden = [
      'JavaScript',
      'JS',
      'OpenAction',
      'AA',
      'Launch',
      'EmbeddedFiles',
      'RichMedia',
      'XFA',
    ];
    const objects = pdf.context.enumerateIndirectObjects();
    if (objects.length > 20000) throw new Error('complex');
    const visited = new Set();
    const inspect = (object) => {
      if (!object || typeof object !== 'object' || visited.has(object)) return;
      visited.add(object);
      if (visited.size > 50000) throw new Error('complex');
      if (object instanceof PDFDict) {
        if (forbidden.some((name) => object.has(PDFName.of(name))))
          throw new Error('active content');
        for (const [, child] of object.entries()) inspect(child);
      } else if (object instanceof PDFArray) {
        for (let i = 0; i < object.size(); i++) inspect(object.get(i));
      } else if (object.dict instanceof PDFDict) inspect(object.dict);
    };
    for (const [, object] of objects) inspect(object);
    parentPort.postMessage({
      success: true,
      data: {
        sha256: createHash('sha256').update(bytes).digest('hex'),
        sizeBytes: bytes.length,
        contentType: 'application/pdf',
        pageCount: pages,
      },
    });
  } catch {
    parentPort.postMessage({ success: false });
  }
})();
