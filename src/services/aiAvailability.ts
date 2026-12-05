export const describeAiError = (error: unknown) => {
  if ((error as { code?: string })?.code === 'email_verification_required')
    return 'Confirme seu e-mail pelo link recebido e atualize a confirmação na tela Perfil. Seu PDF permanece salvo.';
  return 'A análise está indisponível. Seu PDF permanece salvo e você pode continuar sem usar IA.';
};
