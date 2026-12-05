import { runTransaction } from 'firebase/firestore';
import { auth } from '../../src/services/firebase';
import { createMissingProfile } from '../../src/services/profileRecovery';
jest.mock('../../src/services/firebase', () => ({
  auth: { currentUser: { uid: 'alice', email: 'alice@example.invalid' } },
  db: {},
}));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn(() => 'users/alice'),
  runTransaction: jest.fn(),
  serverTimestamp: jest.fn(() => 'SERVER_TIMESTAMP'),
}));
test('recuperação não sobrescreve um perfil existente', async () => {
  const set = jest.fn();
  jest
    .mocked(runTransaction)
    .mockImplementation(async (_db, work) =>
      work({ get: async () => ({ exists: () => true }), set } as never),
    );
  await createMissingProfile('Ana', true);
  expect(set).not.toHaveBeenCalled();
});
test('recuperação cria somente o perfil ausente após consentimento explícito', async () => {
  const set = jest.fn();
  jest
    .mocked(runTransaction)
    .mockImplementation(async (_db, work) =>
      work({ get: async () => ({ exists: () => false }), set } as never),
    );
  await expect(createMissingProfile('Ana', false)).rejects.toThrow('PROFILE_INPUT_REQUIRED');
  await createMissingProfile('Ana', true);
  expect(set).toHaveBeenCalledWith(
    'users/alice',
    expect.objectContaining({
      uid: auth?.currentUser?.uid,
      termsAccepted: true,
      onboardingCompleted: false,
    }),
  );
});
