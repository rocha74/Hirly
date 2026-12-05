# Como testar e preparar o piloto da Hirly

Atualização de entrega: 2 de novembro de 2026.

## 1. Teste a versão atual hoje

Extraia **Hirly-demo-2026-11-02.zip** ou o pacote completo. Abra **ABRIR-PREVIA.cmd**, mantenha a janela aberta e acesse **http://127.0.0.1:8787**. Escolha **Explorar demonstração**. Não abra o index.html por duplo clique: o aplicativo precisa do servidor local.

O iniciador procura o Node instalado ou o Node incluído no Codex. Se nenhum existir, instale Node.js 22 pelo site oficial. A prévia compilada não precisa instalar os pacotes de desenvolvimento.

Roteiro de dez minutos:

1. Escolha estágio, uma área, modalidades, cidade e UF; conclua o cadastro demonstrativo.
2. Busque uma vaga por cargo ou empresa e troque o filtro de modalidade.
3. Salve uma vaga e confirme que aparece em Salvas. Remova e confira a atualização.
4. Abra detalhes e leia os requisitos e a compatibilidade. Compatibilidade não significa chance de contratação.
5. Simule uma candidatura. Escolha “Ainda não” e confirme que não aparece em Candidaturas. Repita escolhendo “Sim, me candidatei”; agora o registro deve aparecer.
6. Mude o status para Entrevista. Recarregue a página e confira a persistência local.
7. Edite nome, curso e competências no Perfil, salve e volte ao feed.
8. Envie um feedback demonstrativo: o app deve dizer que nenhum dado foi enviado.

PDF, IA e materiais assistidos precisam de uma conta conectada. A demonstração não valida essas integrações reais. Não use dados pessoais no primeiro teste.

Se a porta 8787 estiver ocupada, encerre a prévia anterior ou defina HIRLY_PREVIEW_PORT com outra porta no terminal. Se aparecer uma configuração demonstrativa antiga, altere as preferências pelo Perfil; sair e entrar na demonstração preserva os dados locais por design.

## 2. Informações e acesso que dependem de você

| Item | O que é necessário | Como fornecer |
|---|---|---|
| Firebase | ID do projeto de piloto e confirmação de que você administra o projeto | O ID pode ser informado no chat; a configuração pública do app fica no arquivo .env local |
| Expo/EAS | Conta proprietária e projeto correto | Informe o nome da conta; confirme a referência antiga de owner/projectId em app.json antes de usá-la |
| Apple | Apple Developer ativa e acesso ao App Store Connect | Faça a autenticação na ferramenta oficial; não envie senha, token ou certificado no chat |
| Identificação e canais | Nome do responsável e e-mails oficiais de suporte e privacidade | Informe os textos para substituir os campos obrigatórios dos documentos |
| Documentos públicos | Textos revisados e URLs de termos, privacidade, suporte e exclusão | Confirme o endereço/domínio sob seu controle; hirly.app nos arquivos antigos não comprova que ele esteja disponível ou pertença à Hirly |
| IA | Secret da Anthropic e limites de gasto/uso | Configure diretamente no Firebase e no provedor; não envie a chave aqui |
| Conteúdo e teste | Pelo menos dez vagas atuais verificadas e um iPhone/Android para teste | A equipe revisa as fontes e executa o roteiro abaixo em aparelhos reais |

Copie pilot.config.example.json para pilot.config.json e preencha os dados públicos. As confirmações em manualConfirmation começam falsas. Elas são registros do trabalho realizado, não botões para dispensar a validação.

## 3. Ligar o piloto real

1. Confirme o projeto Firebase separado. Ative Auth por e-mail/senha, Firestore e Storage. Defina limites e alertas de gasto.
2. Copie .env.staging.example para .env e preencha os seis campos públicos do Firebase. Nunca use chave de serviço ou da Anthropic no app.
3. Execute pnpm install --frozen-lockfile. Consulte functions/README.md para os parâmetros e comandos de implantação, sempre com o projeto explícito.
4. Implante as regras, os índices e as Functions no projeto confirmado. Não basta preencher o .env: as callables precisam existir no servidor.
5. Crie uma conta fictícia, confirme o e-mail e conclua o perfil. Conceda administração somente ao UID escolhido, criando admins/UID no console autorizado. O app não permite autopromoção a administrador.
6. Revise e publique vagas pela Administração. O catálogo antigo continua como material de revisão; não há republicação automática.
7. Para IA, cadastre o Secret e habilite as funcionalidades desejadas em AI_ENABLED_FEATURES. Sem isso o app permanece utilizável sem IA. Teste inicialmente com currículo fictício.
8. Leia o feedback em feedback no console do Firebase, com a conta administrativa. A coleta externa de analytics não foi ativada nesta entrega.

A distribuição inicial deve ser restrita aos convidados. O cadastro por Firebase não implementa uma allowlist geral; se for necessário impedir tecnicamente qualquer cadastro externo, isso deve ser configurado antes de ampliar os convites. App Check e monitoramento externo ainda exigem integração operacional.

## 4. Android e iPhone

Os perfis foram preparados em eas.json. Eles precisam da configuração Firebase do piloto no ambiente EAS **preview**, além das contas e credenciais corretas.

Para gerar um APK interno de Android, depois de confirmar a conta/projeto:

```text
pnpm dlx eas-cli build --platform android --profile pilot-android
```

Para gerar um build iOS de piloto destinado ao TestFlight:

```text
pnpm dlx eas-cli build --platform ios --profile pilot-ios
pnpm dlx eas-cli submit --platform ios --profile pilot-ios
```

O submit deve selecionar o build de piloto correto. O perfil iOS usa com.hirly.app.staging; confira/crie o aplicativo correspondente no App Store Connect. A conta Apple e a submissão precisam ser concluídas pelo responsável. Esses comandos não foram executados nesta reconstrução e podem consumir a cota/plano de build da conta.

O SDK preservado é Expo 54. Não presuma compatibilidade com qualquer versão instalada do Expo Go. Para validar o piloto, use os builds próprios. Os bundles Android/iOS exportados localmente não são APKs nem IPAs assinados.

Referências oficiais: [ambiente Expo](https://docs.expo.dev/get-started/set-up-your-environment/), [distribuição interna](https://docs.expo.dev/build/internal-distribution/), [submissão iOS](https://docs.expo.dev/submit/ios/).

## 5. Roteiro obrigatório no ambiente conectado

Execute em pelo menos um iPhone e um Android, registrando aparelho, versão do sistema, build, resultado e captura de qualquer erro.

- Cadastro, confirmação de e-mail, login, saída e retomada de cadastro interrompido.
- No login, toque em **Esqueci minha senha**, informe o e-mail de uma conta de teste e peça o link. Abra o e-mail, crie outra senha e confira que a nova senha funciona. A demonstração não usa o Firebase e não solicita links reais.
- Feed, filtros, paginação, busca e atualização após ficar offline. Nenhuma vaga expirada deve ser apresentada como disponível.
- Salvar/remover vaga, sair e entrar novamente; consultar uma vaga salva fora da primeira página.
- Abrir o site de uma vaga sem confirmar envio; o tracker não deve inventar uma candidatura. Confirmar envio e verificar um único registro.
- Enviar PDF fictício válido; recusar arquivo fora do formato/tamanho; substituir e remover sem perder dados em falha de rede.
- Autorizar IA separadamente, revisar e descartar campos; o e-mail de login não deve ser sobrescrito pela extração.
- Preparar, editar e aprovar materiais; conferir a revisão atual; abrir assistência, copiar e voltar ao site. Copiar não significa preencher nem enviar.
- Trocar de conta enquanto uma operação está em andamento; nenhum dado da conta anterior deve reaparecer.
- Denunciar uma vaga, enviar feedback e conferir o recebimento administrativo.
- Solicitar exclusão com uma conta descartável do piloto. Conferir bloqueio, remoção dos dados, rejeição de escrita tardia e processamento das varreduras de Storage.

A exclusão possui período de drenagem e flag operacional de validação. Não marque STORAGE_DELETION_FENCE_VERIFIED como true sem o teste correspondente. A interface informa solicitação recebida enquanto a limpeza não é certificada como concluída.

## 6. Critério de entrada no piloto

```text
pnpm verify:pilot
pnpm pilot:readiness
```

O primeiro comando deve passar na versão final. O segundo deve listar claramente o que ainda falta. No estado entregue, as informações externas, documentos e testes em aparelhos permanecem pendentes; código de saída 2 é esperado.

Antes de convidar candidatos: completar os responsáveis/textos, publicar páginas revisadas, validar Firebase/IA reais, gerar os builds assinados, executar o roteiro nos dois sistemas e ter vagas atuais. Comece com uma turma pequena acompanhada pela equipe; registre falhas e resultados antes de aumentar o público.

## Limites da entrega

O envio por e-mail em um toque tem um [roteiro próprio de teste e ativação](docs/CANDIDATURA-EM-UM-TOQUE.md). O serviço real depende do ambiente conectado, scanner privado, domínio verificado e caixas de teste. A demonstração utiliza dados locais. Não houve deploy, envio externo, chamada real à Anthropic, build assinado ou alteração remota do GitHub nesta entrega. O site institucional completo e as integrações com ATS permanecem pendentes.
