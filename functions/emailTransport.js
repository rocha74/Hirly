'use strict';
const net = require('node:net');
const { createHmac, timingSafeEqual } = require('node:crypto');
const { validatePdf, MAX_PDF_BYTES } = require('./shared/pdfValidation');
const { emailOk, advance } = require('./emailApply');

function settings(env = process.env) {
  const from = env.HIRLY_EMAIL_FROM || '';
  const recipients = (env.HIRLY_EMAIL_TEST_RECIPIENTS || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim());
  return {
    from,
    allows: (to) =>
      emailOk(from) &&
      emailOk(to) &&
      (env.HIRLY_EMAIL_MODE === 'live' ||
        (env.HIRLY_EMAIL_MODE === 'test' && recipients.includes(to.toLowerCase()))),
  };
}
// The clamd endpoint runs on the operator's private network. No PDF is sent to a public scanning service.
function scanPdf(bytes, host, port = 3310) {
  if (!host || !Number.isInteger(port) || port <= 0 || port > 65535)
    throw new Error('SCANNER_UNCONFIGURED');
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let reply = '';
    const timer = setTimeout(() => socket.destroy(new Error('SCAN_TIMEOUT')), 15000);
    socket.once('close', () => {
      clearTimeout(timer);
      reject(new Error('SCAN_INCOMPLETE'));
    });
    socket.once('error', reject);
    socket.on('data', (chunk) => {
      reply += chunk.toString('utf8');
      if (reply.length > 2048 || reply.includes('\0')) {
        if (reply === 'stream: OK\0') resolve();
        else reject(new Error('SCAN_NOT_CLEAN'));
        socket.destroy();
      }
    });
    socket.once('connect', () => {
      const length = Buffer.alloc(4);
      length.writeUInt32BE(bytes.length);
      socket.write('zINSTREAM\0');
      socket.write(length);
      socket.write(bytes);
      socket.write(Buffer.alloc(4));
    });
  });
}
function loadPdf(bucket, scan) {
  return async (packet) => {
    const file = bucket.file(packet.path, { generation: packet.generation });
    const [meta] = await file.getMetadata();
    if (
      meta.generation !== packet.generation ||
      meta.contentType !== 'application/pdf' ||
      !(Number(meta.size) > 0 && Number(meta.size) <= MAX_PDF_BYTES)
    )
      throw new Error('CV_CHANGED');
    const [bytes] = await file.download({ validation: 'crc32c' });
    if (bytes.length !== Number(meta.size)) throw new Error('CV_CHANGED');
    await validatePdf(bytes);
    await scan(bytes);
    return bytes;
  };
}
function resendTransport({ key, from, request = fetch }) {
  return async (p, bytes, id) => {
    const text = [
      'Olá,',
      '',
      p.name + ' se candidata à vaga ' + p.title + ' pela Hirly.',
      'O currículo segue em anexo. Responda a esta mensagem para falar com a pessoa candidata.',
      ...p.questions.flatMap((question, i) => ['', question, p.answers[i]]),
    ].join('\n');
    const response = await request('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      headers: {
        authorization: 'Bearer ' + key(),
        'content-type': 'application/json',
        'Idempotency-Key': id,
      },
      signal: AbortSignal.timeout(18000),
      body: JSON.stringify({
        from: 'Hirly <' + from() + '>',
        to: [p.to],
        reply_to: p.email,
        subject: 'Candidatura | ' + p.title,
        text,
        attachments: [{ filename: 'Curriculo.pdf', content: bytes.toString('base64') }],
        tags: [{ name: 'hirly_attempt', value: id }],
      }),
    });
    if (!response.ok) return { rejected: [400, 401, 403, 422].includes(response.status) };
    const data = await response.json();
    return { id: typeof data.id === 'string' && data.id ? data.id : null };
  };
}
function verifiedEvent(raw, headers, secret, now = Date.now()) {
  const id = headers['svix-id'],
    time = headers['svix-timestamp'],
    signature = headers['svix-signature'];
  if (
    !Buffer.isBuffer(raw) ||
    raw.length > 262144 ||
    !secret?.startsWith('whsec_') ||
    !id ||
    !/^\d{10}$/.test(time) ||
    Math.abs(now / 1000 - Number(time)) > 300 ||
    typeof signature !== 'string'
  )
    return null;
  const digest = createHmac('sha256', Buffer.from(secret.slice(6), 'base64'))
    .update(id + '.' + time + '.')
    .update(raw)
    .digest('base64');
  if (
    !signature.split(' ').some((value) => {
      const check = Buffer.from(value);
      const expected = Buffer.from('v1,' + digest);
      return check.length === expected.length && timingSafeEqual(check, expected);
    })
  )
    return null;
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    return null;
  }
}
function handleEvent({ firestore, secret }) {
  return async (req, res) => {
    if (req.method !== 'POST') return res.sendStatus(405);
    const event = verifiedEvent(req.rawBody, req.headers, secret());
    if (!event) return res.sendStatus(401);
    const id = event.data?.tags?.hirly_attempt;
    const states = {
      'email.sent': 'accepted',
      'email.delivered': 'delivered',
      'email.bounced': 'failed',
      'email.failed': 'failed',
      'email.complained': 'failed',
      'email.suppressed': 'failed',
    };
    const state = states[event.type],
      providerId = event.data?.email_id;
    if (!state || !/^[0-9a-f-]{36}$/.test(id || '') || typeof providerId !== 'string')
      return res.sendStatus(204);
    const rows = await firestore
      .collectionGroup('emailApplicationAttempts')
      .where('key', '==', id)
      .limit(1)
      .get();
    if (!rows.empty) {
      const uid = rows.docs[0].ref.parent.parent.id;
      try {
        await advance({
          firestore,
          uid,
          id,
          state,
          providerId,
          suppress: ['email.bounced', 'email.complained', 'email.suppressed'].includes(event.type),
          ...(state === 'failed'
            ? { reason: 'O provedor informou uma falha ou restrição na entrega.' }
            : {}),
        });
      } catch (error) {
        if (error.message !== 'ACCOUNT_UNAVAILABLE') throw error;
      }
    }
    return res.sendStatus(204);
  };
}
module.exports = { settings, scanPdf, loadPdf, resendTransport, verifiedEvent, handleEvent };
