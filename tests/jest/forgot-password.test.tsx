import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ForgotPasswordScreen } from '../../src/screens/auth/ForgotPasswordScreen';

function renderRecovery(email: string, requestReset = jest.fn().mockResolvedValue(undefined)) {
  const onBack = jest.fn();
  render(
    <ForgotPasswordScreen
      email={email}
      onEmailChange={jest.fn()}
      onRequestReset={requestReset}
      onBack={onBack}
    />,
  );
  return { onBack, requestReset };
}

test('valida o e-mail antes de solicitar o link', () => {
  const { requestReset } = renderRecovery('endereço inválido');
  fireEvent.press(screen.getByRole('button', { name: 'Enviar link de redefinição' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Informe um e-mail válido.');
  expect(requestReset).not.toHaveBeenCalled();
});

test('aproveita o e-mail do login e bloqueia pedidos simultâneos', async () => {
  let finishRequest!: () => void;
  const { onBack, requestReset } = renderRecovery(
    '  pessoa@example.test  ',
    jest.fn(
      () =>
        new Promise<void>((resolve) => {
          finishRequest = resolve;
        }),
    ),
  );
  const submit = screen.getByRole('button', { name: 'Enviar link de redefinição' });
  act(() => {
    fireEvent.press(submit);
    fireEvent.press(submit);
  });
  expect(requestReset).toHaveBeenCalledTimes(1);
  expect(requestReset).toHaveBeenCalledWith('pessoa@example.test');
  await act(async () => finishRequest());
  expect(screen.getByText('Confira seu e-mail')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Voltar para entrar' }));
  expect(onBack).toHaveBeenCalledTimes(1);
});

test.each(['auth/user-not-found', 'auth/user-disabled'])(
  'a confirmação não revela o estado da conta para %s',
  async (code) => {
    renderRecovery('pessoa@example.test', jest.fn().mockRejectedValue({ code }));
    fireEvent.press(screen.getByRole('button', { name: 'Enviar link de redefinição' }));
    expect(await screen.findByText('Confira seu e-mail')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  },
);

test('uma falha de rede permite tentar novamente', async () => {
  const requestReset = jest
    .fn()
    .mockRejectedValueOnce({ code: 'auth/network-request-failed' })
    .mockResolvedValueOnce(undefined);
  renderRecovery('pessoa@example.test', requestReset);
  fireEvent.press(screen.getByRole('button', { name: 'Enviar link de redefinição' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Confira sua conexão e tente novamente.',
  );
  fireEvent.press(screen.getByRole('button', { name: 'Enviar link de redefinição' }));
  expect(await screen.findByText('Confira seu e-mail')).toBeTruthy();
  expect(requestReset).toHaveBeenCalledTimes(2);
});
