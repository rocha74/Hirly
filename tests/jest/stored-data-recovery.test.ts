import { normalizeJob, normalizeUserProfile } from '../../src/utils/storedData';
test('dados antigos malformados não quebram o perfil nem reutilizam currículo de outra conta', () => {
  const value = normalizeUserProfile('alice', {
    uid: 'bob',
    name: 123,
    skills: {},
    preferredModes: null,
    termsAccepted: 'true',
    cv: { storagePath: 'users/bob/cv/private.pdf' },
    supportingDocuments: [{ id: 'bad', storagePath: 'users/alice/attachments/../cv/file.pdf' }],
  });
  expect(value.uid).toBe('alice');
  expect(value.name).toBe('');
  expect(value.skills).toEqual([]);
  expect(value.preferredModes).toEqual([]);
  expect(value.termsAccepted).toBe(false);
  expect(value.cv).toBeNull();
  expect(value.supportingDocuments).toEqual([]);
});
test('normalização preserva conteúdo válido e restringe campos renderizados a tipos seguros', () => {
  const profile = normalizeUserProfile('alice', {
    name: 'Ana',
    skills: ['Excel'],
    cv: { storagePath: 'users/alice/cv/resume-1.pdf' },
  });
  expect(profile.skills).toEqual(['Excel']);
  expect(profile.cv?.storagePath).toBe('users/alice/cv/resume-1.pdf');
  const job = normalizeJob('job-1', {
    title: 'Estágio',
    company: {},
    requiredSkills: 'React',
    benefits: [null, 'VR'],
  });
  expect(job.title).toBe('Estágio');
  expect(job.company).toBe('');
  expect(job.requiredSkills).toEqual([]);
  expect(job.benefits).toEqual(['VR']);
});
