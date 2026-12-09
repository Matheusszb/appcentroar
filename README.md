# Centro Ar Climatização — Agenda de Serviços

PWA interno para gerenciar agendamentos, clientes, equipamentos, fotos, ordens de serviço e financeiro. Feito com Next.js, TypeScript, Tailwind CSS e Supabase.

## Preparar o Supabase

Se o projeto Supabase da Centro Ar já está em uso, execute [supabase/deliveries.sql](supabase/deliveries.sql) e [supabase/warranties.sql](supabase/warranties.sql) no SQL Editor do mesmo projeto. O segundo script salva as garantias e suas prorrogações e agenda a exclusão definitiva 20 dias após o vencimento com Supabase Cron. Projetos novos usam apenas `setup.sql`.

1. Crie um **projeto exclusivo** na sua conta Supabase.
2. No **SQL Editor**, execute [supabase/setup.sql](supabase/setup.sql) uma vez. A migração cria tabelas, índices, regras RLS e o bucket privado `service-photos`.
3. Em **Authentication → Sign In / Providers → User Signups**, desative **Allow new users to sign up**. Não há tela de cadastro no app.
4. Em **Authentication → Users**, crie o usuário administrativo com e-mail e senha. Copie o UUID dele.
5. No **SQL Editor**, execute `insert into public.admins (user_id) values ('UUID-DO-USUARIO');` trocando pelo UUID real. Repita para cada administrador autorizado.
6. Em **Authentication → URL Configuration**, configure o domínio da Vercel como Site URL e Redirect URL. Para desenvolvimento, adicione também `http://localhost:3000/**`.
7. Copie a **Project URL** e a **Publishable key** da área de API Keys. Nunca use a `service_role` ou outra chave secreta em variável `NEXT_PUBLIC_`.

### Entrar com usuário ou e-mail

O formulário aceita o e-mail administrativo ou o usuário `centroar`, sempre com a senha da mesma conta no Supabase Auth. Para ativar o usuário curto, adicione `LOGIN_ALIAS_EMAIL` nas variáveis de ambiente da Vercel com o **e-mail da conta administrativa**, como tipo **Secret**. O app usa esse valor apenas no servidor. Crie a conta com o e-mail e a senha escolhida em **Authentication → Users** e adicione o UUID em `public.admins` conforme o passo 5. A senha não deve ser colocada em variável de ambiente nem no código.

Os dados não ficam públicos: todas as tabelas de negócio exigem autenticação e vínculo em `public.admins`. Fotos ficam em bucket privado com acesso controlado por RLS. O aplicativo só cria URLs temporárias para visualizar as imagens.

## Rodar localmente

```powershell
Copy-Item .env.example .env.local
# Edite .env.local com a URL e as chaves reais.
npm.cmd install
npm.cmd run dev
```

Abra `http://localhost:3000`. Sem as variáveis, o aplicativo mostra uma tela de configuração. A opção **Continuar conectado** mantém a sessão entre aberturas do navegador. Desmarcada, a sessão fica na aba atual. A senha nunca é salva pelo app.

## Publicar na Vercel

1. Envie a pasta para um repositório Git e importe esse repositório como projeto **Next.js** na Vercel, ou faça o deploy pela CLI da Vercel.
2. Em **Settings → Environment Variables**, configure todas as variáveis de `.env.example` com os valores reais. As variáveis sem `NEXT_PUBLIC_` são privadas do servidor.
3. Faça o deploy. Use o domínio definitivo na configuração de URL do Supabase.
4. Instale o app pelo menu do Chrome/Android. No iPhone, use **Compartilhar → Adicionar à Tela de Início**.

### Notificações push

O push é opcional. Gere um par VAPID uma vez (`npx web-push generate-vapid-keys`), configure `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT=mailto:seu-email`. Configure também `SUPABASE_SECRET_KEY` com a chave `sb_secret_...` do projeto Supabase e um `CRON_SECRET` longo e aleatório **somente na Vercel**. O nome antigo `SUPABASE_SERVICE_ROLE_KEY` continua aceito para instalações existentes. O cron em [vercel.json](vercel.json) verifica os lembretes uma vez ao dia, às 12:00 UTC (09:00 em São Paulo). Cada administrador ativa o push no próprio dispositivo em **Configurações**. Em iOS, é necessário instalar o PWA na tela inicial para receber push.

Não coloque nenhuma dessas chaves privadas no repositório. A migração precisa ser executada antes de ativar push. Sem as variáveis opcionais de push, agenda e demais funcionalidades continuam disponíveis.

## Regras de uso

- Todos os campos de um serviço são opcionais. Serviços sem data ficam na lista **Sem agendamento**; com data e sem horário aparecem como **Horário a definir**.
- Um ID UUID é gerado automaticamente, com datas de criação e atualização. Conflitos de horário geram aviso, mas não bloqueiam o salvamento.
- Para anexar fotos, salve primeiro o atendimento. As imagens são reduzidas no navegador antes do envio.
- Ao excluir um atendimento, o app remove suas fotos do bucket e o registro do banco.
- Os lembretes no painel e as notificações push dependem dos dados cadastrados. Não há dados fictícios.
- Em **Entregas**, cadastre cliente, marca, modelo, quantidade e previsão de chegada. Marque como recebido quando o aparelho chegar; a data real fica registrada. Entregas pendentes e atrasadas aparecem no painel, e cada cliente mostra suas entregas no histórico.
- Em **Garantias**, cada emissão salva os dados do cliente, serviço e empresa usados no PDF. Você pode baixar novamente, prorrogar com um novo certificado ou excluir manualmente após confirmar em um segundo botão. Em **Configurações → Padrões da garantia**, envie uma vez a assinatura em PNG; o app a guarda no bucket privado `service-photos`. A assinatura entra automaticamente nas ordens de serviço geradas e compartilhadas. A opção **Incluir minha assinatura no PDF** aplica a imagem à garantia marcada. A lista oculta a garantia no 20º dia após o vencimento, e o Supabase Cron apaga definitivamente o registro em sua próxima execução horária.
- Em caso de falta de conexão, o app avisa e mantém a interface instalada disponível. Operações que precisam do banco exigem rede.

## Verificação

```powershell
npm.cmd run typecheck
npm.cmd run build
```

O banco e os fluxos de login, fotos e push só podem ser verificados ponta a ponta depois que este app for ligado ao projeto Supabase da Centro Ar.
