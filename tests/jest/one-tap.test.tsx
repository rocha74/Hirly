import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import { OneTapAction, ActionProps } from '../../src/components/job/OneTapAction';
import { initialAnswers } from '../../src/features/apply/oneTap';
jest.mock('../../src/services/firebase', () => ({ storage: null }));
jest.mock('firebase/storage', () => ({ getDownloadURL: jest.fn(), ref: jest.fn() }));
jest.mock('../../src/services/aiClient', () => ({ callAiFeature: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
function props(questions: string[] = []): ActionProps {
  return {
    profile: { uid: 'u', name: 'Pessoa', email: '' },
    email: '',
    verified: true,
    demo: true,
    ready: true,
    job: {
      id: 'j',
      title: 'Estágio',
      company: 'Empresa',
      location: 'SP',
      applyUrl: '',
      emailApply: { verified: true, to: 'empresa@example.invalid', questions },
    },
    memory: [],
    manual: false,
    submit: jest.fn().mockResolvedValue({ attemptId: 'demo-j', jobId: 'j', state: 'demo' }),
    external: jest.fn(),
    changeCv: jest.fn(),
    showProfile: jest.fn(),
    history: jest.fn(),
  };
}
test('cartão pronto envia uma vez e substitui a ação pelo histórico', async () => {
  const p = props(),
    v = render(<OneTapAction {...p} />);
  const button = v.getByLabelText('Simular envio em um toque');
  act(() => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  await waitFor(() => expect(v.getByLabelText('Envio simulado · Ver histórico')).toBeTruthy());
  expect(p.submit).toHaveBeenCalledTimes(1);
});
test('pergunta ausente abre no cartão, exige resposta e memoriza somente por escolha', async () => {
  const q = 'Você pode trabalhar das 9h às 15h?',
    p = props([q]),
    v = render(<OneTapAction {...p} />);
  fireEvent.press(v.getByLabelText('Responder 1 pergunta'));
  expect(p.submit).not.toHaveBeenCalled();
  fireEvent.changeText(v.getByLabelText(q), 'Sim');
  fireEvent.press(v.getByLabelText('Reutilizar para esta mesma pergunta'));
  fireEvent.press(v.getByLabelText('Simular envio em um toque'));
  await waitFor(() =>
    expect(p.submit).toHaveBeenCalledWith('j', expect.anything(), ['Sim'], [true]),
  );
  expect(
    initialAnswers([q, q.replace('9h', '8h')], [{ question: q, answer: 'Sim' }], p.profile),
  ).toEqual(['Sim', '']);
});
test('vaga externa abre direto, pode copiar materiais e não tenta envio', () => {
  const p = props();
  p.job.emailApply = null;
  const v = render(<OneTapAction {...p} />);
  fireEvent.press(v.getByLabelText('Simular conclusão no site'));
  expect(p.external).toHaveBeenCalledTimes(1);
  expect(p.submit).not.toHaveBeenCalled();
});
test('falha ambígua oferece consulta ao histórico, sem repetir envio', async () => {
  const p = props();
  p.submit = jest.fn().mockRejectedValue(new Error('offline'));
  const v = render(<OneTapAction {...p} />);
  fireEvent.press(v.getByLabelText('Simular envio em um toque'));
  await waitFor(() =>
    expect(v.getByLabelText('Consultar tentativas em Candidaturas')).toBeTruthy(),
  );
  expect(v.queryByLabelText('Simular envio em um toque')).toBeNull();
});
