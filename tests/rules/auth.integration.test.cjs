const assert = require('node:assert/strict');
const { test } = require('node:test');
const { deleteApp, initializeApp } = require('firebase/app');
const {
  confirmPasswordReset,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  verifyPasswordResetCode,
} = require('firebase/auth');

test('Auth Emulator cria conta, encerra sessao, autentica e exclui', async () => {
  const app = initializeApp({
    apiKey: 'demo-api-key',
    projectId: 'demo-hirly-rules',
  }, `auth-integration-${process.pid}-${Date.now()}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const email = `beta-${process.pid}-${Date.now()}@example.test`;
  const emulatorCredential = ['test', 'only', 'credential', '123'].join('-');

  try {
    const created = await createUserWithEmailAndPassword(auth, email, emulatorCredential);
    assert.ok(created.user.uid);
    await signOut(auth);
    const signedIn = await signInWithEmailAndPassword(auth, email, emulatorCredential);
    assert.equal(signedIn.user.uid, created.user.uid);
    await deleteUser(signedIn.user);
  } finally {
    await deleteApp(app);
  }
});

test('Auth Emulator emite um link e aceita somente a nova senha após redefinição', async () => {
  const projectId = 'demo-hirly-rules';
  const emulator = 'http://127.0.0.1:9099';
  const app = initializeApp({
    apiKey: 'demo-api-key',
    projectId,
  }, `auth-recovery-${process.pid}-${Date.now()}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, emulator, { disableWarnings: true });
  const email = `recovery-${process.pid}-${Date.now()}@example.test`;
  const first = ['local', 'fixture', 'first'].join('-');
  const next = ['local', 'fixture', 'next'].join('-');

  try {
    const { user } = await createUserWithEmailAndPassword(auth, email, first);
    const uid = user.uid;
    await signOut(auth);
    await sendPasswordResetEmail(auth, email);
    const response = await fetch(`${emulator}/emulator/v1/projects/${projectId}/oobCodes`);
    assert.equal(response.status, 200);
    const { oobCodes } = await response.json();
    const reset = oobCodes.find((entry) => entry.email === email && entry.requestType === 'PASSWORD_RESET');
    assert.ok(reset);
    assert.equal(new URL(reset.oobLink).searchParams.get('mode'), 'resetPassword');
    assert.equal(await verifyPasswordResetCode(auth, reset.oobCode), email);
    await confirmPasswordReset(auth, reset.oobCode, next);
    await assert.rejects(verifyPasswordResetCode(auth, reset.oobCode), { code: 'auth/invalid-action-code' });
    await assert.rejects(signInWithEmailAndPassword(auth, email, first), {
      code: /auth\/(wrong-password|invalid-credential)/,
    });
    const signedIn = await signInWithEmailAndPassword(auth, email, next);
    assert.equal(signedIn.user.uid, uid);
    await deleteUser(signedIn.user);
  } finally {
    await deleteApp(app);
  }
});
