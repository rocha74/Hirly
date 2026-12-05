import type { Job, UserProfile } from '../../types';
export interface EmailReview {
  version: string;
  title: string;
  company: string;
  to: string;
  questions: string[];
  name: string;
  email: string;
  path: string;
  generation: string;
  fileName: string;
}
export interface EmailReceipt {
  jobId: string;
  title: string;
  company: string;
  attemptId: string;
  createdAtMs: number;
  state: 'queued' | 'verifying' | 'accepted' | 'delivered' | 'failed' | 'retryable' | 'demo';
  reason?: string;
}
export const receiptLabels: Record<EmailReceipt['state'], string> = {
  queued: 'Aguardando envio',
  verifying: 'Envio em verificação',
  accepted: 'Aceito pelo serviço de e-mail',
  delivered: 'E-mail entregue ao servidor da empresa',
  failed: 'Falha no envio ou na entrega',
  retryable: 'Envio não iniciado',
  demo: 'Envio simulado',
};
export function emailReview(
  job: Job,
  profile: UserProfile,
  email: string,
  demo: boolean,
): EmailReview | null {
  const route = job.emailApply;
  if (
    (!demo && process.env.EXPO_PUBLIC_HIRLY_EMAIL_APPLY !== 'true') ||
    !route?.verified ||
    typeof route.to !== 'string' ||
    !Array.isArray(route.questions) ||
    route.questions.length > 6 ||
    !route.questions.every((q) => typeof q === 'string' && q.trim() && q.length <= 220)
  )
    return null;
  const cv = demo
    ? {
        storagePath: 'demo/curriculo.pdf',
        storageGeneration: '1',
        fileName: 'Currículo de exemplo.pdf',
      }
    : profile.cv;
  return {
    version: 'email-2026-12-05',
    title: job.title,
    company: job.company,
    to: route.to,
    questions: route.questions,
    name: profile.name,
    email: demo ? 'candidata@example.invalid' : email,
    path: cv?.storagePath || '',
    generation: cv?.storageGeneration || '',
    fileName: cv?.fileName || '',
  };
}
export type AnswerMemory = { question: string; answer: string }[];
export function initialAnswers(questions: string[], memory: AnswerMemory, profile: UserProfile) {
  return questions.map((q) => {
    if (q === 'Apresente-se para esta vaga.') return '';
    const saved = memory.find(
      (a) => a.question.normalize('NFC').trim() === q.normalize('NFC').trim(),
    );
    if (saved) return saved.answer;
    // Only unambiguous canonical questions reuse structured profile fields.
    if (q === 'Qual é o seu curso?' && profile.course) return profile.course;
    if (q === 'Qual é o seu ano de formatura?' && profile.graduationYear)
      return String(profile.graduationYear);
    return '';
  });
}
