# Backend do Hirly reconstruído

O backend declara Node.js 22. Instale as dependências a partir da raiz com `pnpm install --frozen-lockfile`; o lockfile ativo é o `pnpm-lock.yaml` da raiz.

## Configuração do piloto

Confirme primeiro o ID do projeto. Os comandos abaixo são instruções para execução posterior, não foram usados para publicar esta reconstrução.

1. Use um projeto separado de piloto com Auth por e-mail/senha, Firestore e Storage configurados.
2. Revise regras, índices, região, APIs e faturamento necessários às Functions e ao Scheduler.
3. Crie os parâmetros a partir de `functions/.env.example`, em `functions/.env.ID-DO-PROJETO`.
4. Cadastre a chave da Anthropic como Secret, pelo canal seguro do Firebase:

```text
pnpm exec firebase functions:secrets:set ANTHROPIC_API_KEY --project ID-DO-PROJETO
```

Nunca coloque esse segredo no Git, neste documento, no chat ou no aplicativo.

`AI_ENABLED_FEATURES` é vazio por padrão. Habilite somente depois de configurar limites e testar com dados fictícios. Valores suportados: `cv_parse,job_summary,match_explanation,cv_coach`. Contas usadas na IA precisam confirmar o e-mail; análise de PDF exige consentimento vigente para a Anthropic.

## Publicação após confirmação do projeto

```text
pnpm exec firebase deploy --project ID-DO-PROJETO --only firestore:rules,firestore:indexes,storage
pnpm exec firebase deploy --project ID-DO-PROJETO --only functions
```

O segundo comando pode criar serviços faturáveis e pedir parâmetros/Secret. Confira o projeto e as permissões antes de executá-lo. Não há remoção automática de Functions antigas; inventarie o ambiente existente antes de qualquer migração.

## Exclusão e documentos

A callable de exclusão exige autenticação recente. Ela bloqueia o acesso, remove dados e mantém uma tombstone para recusar escritas tardias. O serviço conserva varreduras durante o período de drenagem de Storage de oito dias. `STORAGE_DELETION_FENCE_VERIFIED` começa em false: não mude essa confirmação sem o teste operacional correspondente.

O worker de candidatura lê a geração aprovada do PDF privado, valida sua estrutura, verifica os mesmos bytes em um ClamAV privado e só então inicia o transporte Resend. O backend começa em modo desligado. Configuração, recibos e teste com caixa controlada estão no [guia de candidatura](../docs/CANDIDATURA-EM-UM-TOQUE.md).

App Check permanece desativado. Sua integração real ainda requer as contas/builds e os testes descritos na documentação original. O piloto deve ter distribuição controlada, acompanhamento de uso e limites de gasto definidos.

## Testes

```text
pnpm verify:pilot
```

Executa os emuladores em `demo-hirly-rules`, com dados fictícios. Inclui preparação/aprovação, sessão externa, confirmação idempotente, rejeição de escrita após exclusão e validação de PDF com geração real do Storage Emulator. Não acessa o Firebase real e não envia candidatura para empresa.
