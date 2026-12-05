'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { settings, loadPdf, resendTransport, verifiedEvent, scanPdf } = require('../emailTransport');
const { reviewFor } = require('../emailApply');
const { PDFDocument } = require('pdf-lib');
const net = require('node:net');
test('optional AI presentation uses only declared facts and produces a bounded draft', () => {
  const { validateAiRequest } = require('../ai/validation');
  const { buildProviderBody, parseProviderResponse } = require('../ai/features');
  const feature = 'application_intro',
    payload = { title: 'Estágio', course: 'Economia', skills: ['Excel'] };
  const parsed = validateAiRequest({ feature, payload });
  assert.equal(
    JSON.parse(buildProviderBody(feature, parsed.payload).messages[0].content).course,
    'Economia',
  );
  assert.throws(() =>
    validateAiRequest({ feature, payload: { ...payload, email: 'a@example.invalid' } }),
  );
  assert.equal(
    parseProviderResponse(feature, {
      content: [{ type: 'tool_use', name: 'draft_intro', input: { text: 'x'.repeat(1800) } }],
    }).text.length,
    1200,
  );
});
test('routes require explicit operating mode and exact staging mailbox', () => {
  const env = { HIRLY_EMAIL_FROM: 'apply@example.invalid' };
  assert.equal(settings(env).allows('hr@example.invalid'), false);
  Object.assign(env, {
    HIRLY_EMAIL_MODE: 'test',
    HIRLY_EMAIL_TEST_RECIPIENTS: ' HR@example.invalid ',
  });
  assert.equal(settings(env).allows('hr@example.invalid'), true);
  assert.equal(settings(env).allows('hr2@example.invalid'), false);
});
test('review refuses expired, unverified, outdated consent and foreign or unversioned CV', () => {
  const now = Date.now(),
    job = {
      isActive: true,
      status: 'live',
      verificationStatus: 'verified',
      curationStatus: 'approved',
      lastVerifiedAt: now,
      applyUrl: 'https://example.invalid/vaga',
      company: 'Empresa',
      title: 'Estágio',
      emailApply: { verified: true, to: 'hr@example.invalid', questions: [] },
    };
  const profile = {
    name: 'Nome',
    termsAccepted: true,
    termsVersion: '2026-12-05',
    privacyVersion: '2026-12-05',
    cv: { storagePath: 'users/u/cv/a.pdf', storageGeneration: '1', fileName: 'cv.pdf' },
  };
  const check = (j, p) => reviewFor(j, p, 'u@example.invalid', 'u', now);
  assert.equal(check(job, profile).to, 'hr@example.invalid');
  for (const patch of [{ expiresAt: now - 1 }, { emailApply: null }, { status: 'paused' }])
    assert.throws(() => check({ ...job, ...patch }, profile));
  for (const patch of [
    { termsAccepted: false },
    { cv: { ...profile.cv, storagePath: 'users/other/cv/a.pdf' } },
    { cv: { ...profile.cv, storageGeneration: '' } },
  ])
    assert.throws(() => check(job, { ...profile, ...patch }));
});
test('mail payload delivers the checked bytes, reply address, answers and idempotency key', async () => {
  let call;
  const transport = resendTransport({
    from: () => 'app@example.invalid',
    key: () => 'fake',
    request: async (url, options) => {
      call = { url, options };
      return { ok: true, json: async () => ({ id: 'provider-1' }) };
    },
  });
  const p = {
    title: 'Estágio',
    name: 'Pessoa',
    to: 'empresa@example.invalid',
    email: 'reply@example.invalid',
    questions: ['Horário?'],
    answers: ['Manhã'],
  };
  assert.deepEqual(await transport(p, Buffer.from('pdf fictício'), 'key-1'), { id: 'provider-1' });
  const body = JSON.parse(call.options.body);
  assert.equal(body.reply_to, p.email);
  assert.deepEqual(body.to, [p.to]);
  assert.match(body.text, /Horário\?\nManhã/);
  assert.equal(Buffer.from(body.attachments[0].content, 'base64').toString(), 'pdf fictício');
  assert.equal(call.options.headers['Idempotency-Key'], 'key-1');
  assert.equal(body.tags[0].value, 'key-1');
});
test('authenticated event accepts a rotated signature and rejects edited, stale and unsigned callbacks', () => {
  const body = Buffer.from('{"type":"email.delivered"}'),
    t = 1800000000,
    secret = Buffer.from('test secret');
  const headers = {
    'svix-id': 'msg_test',
    'svix-timestamp': String(t),
    'svix-signature':
      'v1,bad v1,' +
      createHmac('sha256', secret)
        .update('msg_test.' + t + '.')
        .update(body)
        .digest('base64'),
  };
  const verify = (raw, h, time) =>
    verifiedEvent(raw, h, 'whsec_' + secret.toString('base64'), time);
  assert.equal(verify(body, headers, t * 1000).type, 'email.delivered');
  assert.equal(verify(Buffer.from('{}'), headers, t * 1000), null);
  assert.equal(verify(body, headers, (t + 301) * 1000), null);
  assert.equal(verify(body, {}, t * 1000), null);
});
test('scans pinned PDF bytes, rejects a changed generation and scanner outage', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const bytes = Buffer.from(await pdf.save());
  const packet = { path: 'cv.pdf', generation: '7' };
  const bucket = {
    file: (path, opts) => {
      assert.equal(opts.generation, '7');
      return {
        getMetadata: async () => [
          { generation: '7', contentType: 'application/pdf', size: bytes.length },
        ],
        download: async () => [bytes],
      };
    },
  };
  assert.equal(await loadPdf(bucket, async (b) => assert.deepEqual(b, bytes))(packet), bytes);
  await assert.rejects(
    loadPdf(bucket, async () => {
      throw Error('scanner unavailable');
    })(packet),
    /unavailable/,
  );
  await assert.rejects(
    loadPdf({ file: () => ({ getMetadata: async () => [{ generation: '8' }] }) }, () => {})(packet),
    /CHANGED/,
  );
});
test('clamd stream uses bounded framed bytes and requires explicit clean response', async () => {
  const bytes = Buffer.from('test fixture'),
    good = Buffer.from('stream: OK\0');
  let response = good;
  const server = net.createServer((socket) => {
    let received = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      received = Buffer.concat([received, chunk]);
      if (received.length === 10 + 4 + bytes.length + 4) {
        assert.equal(received.subarray(0, 10).toString(), 'zINSTREAM\0');
        assert.equal(received.readUInt32BE(10), bytes.length);
        assert.deepEqual(received.subarray(14, -4), bytes);
        socket.end(response);
      }
    });
  });
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  try {
    await scanPdf(bytes, '127.0.0.1', server.address().port);
    response = Buffer.from('stream: FOUND\0');
    await assert.rejects(scanPdf(bytes, '127.0.0.1', server.address().port), /SCAN_NOT_CLEAN/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
