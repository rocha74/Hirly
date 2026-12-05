'use strict';
const { createHash, randomUUID } = require('node:crypto');
const { HttpsError } = require('firebase-functions/v2/https');
const { accountFirestore, assertActive } = require('./shared/accountLifecycle');
const { isJobDiscoverable } = require('./shared/jobPipeline');
const VERSION = 'email-2026-12-05';
const hash = (s) => createHash('sha256').update(s).digest('hex');
const emailOk = (s) =>
  typeof s === 'string' && s.length <= 254 && /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(s);
const requireThat = (condition, message) => {
  if (!condition) throw new HttpsError('failed-precondition', message);
};
const textOk = (s, limit) =>
  typeof s === 'string' && s.trim().length > 0 && s.length <= limit && !/[\x00-\x1f\x7f]/.test(s);
const factKey = (q) => hash(q.normalize('NFC').trim());
const addressKey = (s) => hash(s.trim().toLowerCase());
const safeJob = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(id);
function reviewFor(job, profile, email, uid, now) {
  requireThat(isJobDiscoverable(job, now), 'Vaga encerrada ou sem verificação atual.');
  const route = job.emailApply;
  requireThat(
    route?.verified === true &&
      emailOk(route.to) &&
      textOk(job.title, 200) &&
      textOk(job.company, 160) &&
      Array.isArray(route.questions) &&
      route.questions.length <= 6 &&
      route.questions.every((q) => textOk(q, 220)) &&
      new Set(route.questions).size === route.questions.length,
    'Esta vaga exige conclusão no site da empresa.',
  );
  requireThat(
    profile?.termsAccepted === true &&
      profile.privacyVersion === '2026-12-05' &&
      profile.termsVersion === '2026-12-05',
    'Atualize os termos e a privacidade no app.',
  );
  const cv = profile.cv;
  requireThat(
    cv &&
      (cv.storagePath === 'users/' + uid + '/cv.pdf' ||
        (typeof cv.storagePath === 'string' &&
          cv.storagePath.startsWith('users/' + uid + '/cv/') &&
          /^[A-Za-z0-9-]+\.pdf$/.test(cv.storagePath.slice(('users/' + uid + '/cv/').length)))) &&
      /^\d{1,24}$/.test(cv.storageGeneration || '') &&
      textOk(cv.fileName, 200),
    'Adicione ou atualize o currículo PDF no Perfil.',
  );
  requireThat(
    textOk(profile.name, 160) && emailOk(email),
    'Confira seu nome e seu e-mail no Perfil.',
  );
  return {
    version: VERSION,
    title: job.title,
    company: job.company,
    to: route.to,
    questions: route.questions,
    name: profile.name,
    email,
    path: cv.storagePath,
    generation: String(cv.storageGeneration),
    fileName: cv.fileName,
  };
}
function sameReview(left, right) {
  return (
    !!right &&
    Object.entries(left).every(
      ([key, value]) => JSON.stringify(right[key]) === JSON.stringify(value),
    )
  );
}
const fields = (ref, attemptId) => ({
  attempt: ref.collection('emailApplicationAttempts').doc(attemptId),
  consent: ref.collection('emailApplicationConsents').doc(attemptId),
});
// The emulator can signal a transaction lock timeout as INVALID_ARGUMENT instead
// of ABORTED. Retry only that specific rolled-back transaction, never the transport.
async function activeTransaction(firestore, uid, operation) {
  const db = accountFirestore(firestore, uid);
  for (let retry = 0; ; retry++) {
    try {
      return await db.runTransaction(operation);
    } catch (error) {
      if (
        retry >= 2 ||
        error.code !== 3 ||
        !/transaction is invalid or closed/i.test(error.message)
      )
        throw error;
      await new Promise((resolve) => setTimeout(resolve, 80 + Math.floor(Math.random() * 120)));
    }
  }
}
function submitEmail({ firestore, settings, now = Date.now }) {
  return async (request) => {
    const uid = request.auth?.uid;
    await assertActive(firestore, uid);
    const { jobId, review, answers, remember } = request.data || {};
    requireThat(safeJob(jobId), 'Vaga inválida.');
    const owner = firestore.doc('users/' + uid);
    const receipt = owner.collection('emailApplicationProjections').doc(jobId);
    const id = randomUUID(),
      { attempt, consent } = fields(owner, id);
    return activeTransaction(firestore, uid, async (tx) => {
      const previous = (await tx.get(receipt)).data();
      if (previous && previous.state !== 'retryable') return previous;
      if (previous && request.data.retryOf !== previous.attemptId) return previous;
      requireThat(request.auth.token.email_verified === true, 'Confirme seu e-mail no Perfil.');
      const [job, profile, manual] = await tx.getAll(
        firestore.doc('jobs/' + jobId),
        owner,
        owner.collection('applications').doc(jobId),
      );
      requireThat(!manual.exists, 'Você já registrou uma candidatura para esta vaga.');
      const packet = reviewFor(job.data(), profile.data(), request.auth.token.email, uid, now());
      requireThat(
        settings().allows(packet.to),
        'Envio por e-mail indisponível para esta vaga. Você pode usar o site da empresa.',
      );
      requireThat(
        sameReview(packet, review),
        'A vaga ou o currículo mudou. Atualize os dados antes de enviar.',
      );
      requireThat(
        Array.isArray(answers) &&
          answers.length === packet.questions.length &&
          answers.every(
            (a) => typeof a === 'string' && a.trim() && a.length <= 1600 && !a.includes('\0'),
          ) &&
          Array.isArray(remember) &&
          remember.length === answers.length &&
          remember.every((b) => typeof b === 'boolean'),
        'Confira as respostas obrigatórias.',
      );
      const at = now(),
        day = new Date(at).toISOString().slice(0, 10);
      const quotas = [
        owner.collection('emailDailyLimits').doc(day),
        firestore.doc('emailRecipientLimits/' + addressKey(packet.to) + '-' + day),
      ];
      const [personal, recipient, suppressed] = await tx.getAll(
        ...quotas,
        firestore.doc('emailSuppressions/' + addressKey(packet.to)),
      );
      requireThat(!suppressed.exists, 'Esta caixa está indisponível. Consulte o site da empresa.');
      if ((personal.data()?.count || 0) >= 10 || (recipient.data()?.count || 0) >= 100)
        throw new HttpsError('resource-exhausted', 'Limite diário atingido.');
      tx.set(quotas[0], { count: (personal.data()?.count || 0) + 1 });
      tx.set(quotas[1], { count: (recipient.data()?.count || 0) + 1 });
      const projection = {
        jobId,
        title: packet.title,
        company: packet.company,
        state: 'queued',
        attemptId: id,
        createdAtMs: at,
      };
      tx.create(consent, { ...packet, answers, jobId, approvedAtMs: at });
      tx.create(attempt, { jobId, key: id, state: 'queued', createdAtMs: at });
      tx.set(receipt, projection);
      packet.questions.forEach((question, i) => {
        if (question === 'Apresente-se para esta vaga.') return;
        const ref = owner.collection('approvedAnswers').doc('email-' + factKey(question));
        if (remember[i])
          tx.set(ref, { channel: 'oneTap', question, answer: answers[i], updatedAtMs: at });
        else tx.delete(ref);
      });
      return projection;
    });
  };
}
// One transaction arbitrates worker retries, late provider responses and duplicate webhooks.
const ranks = { queued: 0, verifying: 1, accepted: 2, delivered: 3, failed: 4, retryable: 4 };
async function advance({
  firestore,
  uid,
  id,
  state,
  providerId,
  reason,
  suppress,
  expected,
  validate,
}) {
  const owner = firestore.doc('users/' + uid),
    { attempt, consent } = fields(owner, id);
  return activeTransaction(firestore, uid, async (tx) => {
    const a = (await tx.get(attempt)).data();
    if (
      !a ||
      (expected && a.state !== expected) ||
      (a.providerId && providerId && a.providerId !== providerId)
    )
      return false;
    const receipt = owner.collection('emailApplicationProjections').doc(a.jobId);
    if ((await tx.get(receipt)).data()?.attemptId !== id) return false;
    const packet = (await tx.get(consent)).data();
    if (suppress)
      tx.set(firestore.doc('emailSuppressions/' + addressKey(packet.to)), { blocked: true });
    if (!(ranks[state] > ranks[a.state])) return false;
    if (validate) await validate(tx, packet);
    const update = { state, updatedAtMs: Date.now(), ...(reason ? { reason } : {}) };
    tx.update(attempt, { ...update, ...(providerId ? { providerId } : {}) });
    tx.update(receipt, update);
    return true;
  });
}
function deliverEmail({ firestore, settings, readPdf, send, verifyIdentity, now = Date.now }) {
  return async (uid, id) => {
    const owner = firestore.doc('users/' + uid),
      { attempt, consent } = fields(owner, id);
    if ((await attempt.get()).data()?.state !== 'queued') return;
    const p = (await consent.get()).data();
    if (!p) return;
    const transition = (state, options = {}) => advance({ firestore, uid, id, state, ...options });
    const inspect = async (tx) => {
      const [job, profile, blocked, manual] = await tx.getAll(
        firestore.doc('jobs/' + p.jobId),
        owner,
        firestore.doc('emailSuppressions/' + addressKey(p.to)),
        owner.collection('applications').doc(p.jobId),
      );
      requireThat(
        !blocked.exists &&
          !manual.exists &&
          settings().allows(p.to) &&
          now() - p.approvedAtMs < 86400000 &&
          sameReview(reviewFor(job.data(), profile.data(), p.email, uid, now()), p),
        'Atualize a vaga e revise a candidatura.',
      );
    };
    let bytes;
    try {
      await activeTransaction(firestore, uid, inspect);
      bytes = await readPdf(p);
      await verifyIdentity(uid, p.email);
      if (!(await transition('verifying', { expected: 'queued', validate: inspect }))) return;
    } catch (error) {
      if (error.message === 'ACCOUNT_UNAVAILABLE') return;
      await transition('retryable', {
        expected: 'queued',
        reason: 'O envio não começou. Confira seu currículo e a vaga antes de tentar novamente.',
      });
      return;
    }
    // The durable claim precedes all network sends. Uncertain attempts are never sent again.
    let result;
    try {
      result = await send(p, bytes, id);
    } catch {
      return;
    }
    if (result.id) await transition('accepted', { providerId: result.id });
    else if (result.rejected)
      await transition('failed', { reason: 'O provedor recusou o envio. Consulte o suporte.' });
  };
}
module.exports = { submitEmail, deliverEmail, advance, reviewFor, emailOk, VERSION };
