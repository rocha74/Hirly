# Hirly — versão reconstruída para preparação do piloto

Esta base foi reconstruída a partir do GitHub e do ZIP fornecido. As pastas com o código original das telas estavam vazias. O aplicativo atual é uma reimplementação funcional; não é uma recuperação idêntica da versão perdida.

## Testar agora, sem configurar contas

No GitHub, instale as dependências com `pnpm install --frozen-lockfile` e execute `pnpm web`. Abra a URL mostrada no terminal e escolha **Explorar demonstração**.

Se você baixou o pacote de demonstração, extraia-o e execute **ABRIR-PREVIA.cmd**. Mantenha a janela aberta e acesse **http://127.0.0.1:8787**. O pacote já inclui a prévia compilada em `dist-pilot/`; no checkout Git, `pnpm verify:local` pode gerá-la. A demonstração usa vagas fictícias e armazenamento local, sem enviar candidaturas, PDFs ou chamadas de IA.

Veja [PILOTO.md](PILOTO.md) para o roteiro de teste e as informações necessárias para conectar o piloto real.

## Desenvolver

Use Node.js 22 e pnpm. A reconstrução foi verificada no runtime disponível neste computador; a versão exata aparece em `reports/local-verification.json`. O backend declara Node.js 22, conforme as [opções de runtime do Firebase](https://firebase.google.com/docs/functions/manage-functions#set_nodejs_version).

```text
pnpm install --frozen-lockfile
pnpm web
```

No Windows deste computador, `INICIAR-HIRLY.cmd` também encontra o pnpm e o Node incluídos no Codex. Esse iniciador instala dependências quando necessário e abre o servidor de desenvolvimento.

Para acessar contas reais, copie `.env.staging.example` para `.env` e preencha a configuração pública do projeto correto. Nenhuma senha, chave privada ou segredo da Anthropic deve entrar no aplicativo ou em variáveis `EXPO_PUBLIC_*`.

## Verificação reproduzível

```text
pnpm verify:local
pnpm verify:pilot
pnpm pilot:readiness
```

- `verify:local`: integridade de imports, segredos, TypeScript, lint, testes, auditoria das vagas e exportação web/Android/iOS.
- `verify:pilot`: tudo acima, mais os emuladores locais de Auth, Firestore e Storage. Requer Git e Java 21. O executor usa a JRE portátil da pasta de cache quando ela existe; ela não faz parte do pacote.
- `pilot:readiness`: lista pendências de responsáveis, configuração, documentos, aparelhos e operação. **Código de saída 2 significa pendências de lançamento; não é um erro de compilação.**

Os testes são registrados em `reports/`. O relatório de verificação tem uma impressão digital do código para identificar mudanças posteriores. Exportar os bundles nativos não gera APK/IPA assinado nem comprova execução em aparelhos.

## Escopo atual

Cadastro, login, recuperação de senha, confirmação de e-mail, retomada de cadastro incompleto, preferências, feed paginado, busca/filtros, compatibilidade determinística, salvas, candidaturas confirmadas e acompanhamento manual. Inclui PDF opcional com validação no servidor, consentimento e revisão da extração por IA, materiais de candidatura revisáveis, assistência manual no site externo, denúncias, feedback do piloto e administração de vagas.

A IA fica desligada por padrão no backend. Para habilitá-la, configure o Secret no Firebase, habilite as funcionalidades e use uma conta com e-mail confirmado. A análise de PDF também exige consentimento específico.

As 76 vagas do catálogo histórico não foram republicadas. Use apenas oportunidades novamente verificadas na fonte.

## Organização e limites

- `src/`: aplicativo reconstruído.
- `functions/`: handlers recuperados e módulos compartilhados reconstruídos.
- `tests/`: contratos originais e regressões da reconstrução.
- `data/`: catálogo histórico para revisão.
- `docs/`: documentação original preservada; afirmações de testes e funcionalidades em documentos antigos são históricas.
- `website/`: páginas estáticas de termos, privacidade, suporte e exclusão. São rascunhos gerados, não uma restauração do site institucional nem uma publicação online.

Persistem avisos de tipagem/hooks do linter e trabalho de refatoração. Os relatórios mostram a contagem atual. Os evals de IA exercitam contratos determinísticos; não são uma avaliação de qualidade de um modelo real. A coleta externa de analytics e monitoramento não está ativada; o feedback do piloto pode ser lido pela equipe autorizada no Firebase.

Vagas com e-mail de candidatura confirmado podem usar o envio em um toque após configuração do servidor e do aplicativo. Veja [como testar e ativar](docs/CANDIDATURA-EM-UM-TOQUE.md). Para vagas externas, o candidato conclui no site informado. Integrações com ATS e portal empresarial são etapas futuras. A exclusão de conta inicia bloqueio e limpeza com acompanhamento conforme `PILOTO.md`.

## Antes de convidar candidatos

Leia `PILOTO.md`, preencha uma cópia de `pilot.config.example.json` chamada `pilot.config.json` e conclua os testes reais. Não preencha confirmações manuais sem executar as etapas. O código não certifica conformidade jurídica, segurança de produção ou aprovação das lojas.
