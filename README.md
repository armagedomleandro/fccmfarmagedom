# FCCMF / Armageddon — sistema de campeonatos

Aplicação Next.js em desenvolvimento para eventos de fisiculturismo. As marcas originais estão em `public/assets`. O `index.html` da raiz é a primeira prévia estática; o aplicativo usa as rotas em `src/app`.

## O que já está implementado

- Tela de entrada com as duas logos, troca obrigatória da senha temporária no primeiro acesso e sessão revogável com inatividade de 30 minutos.
- Bloqueio temporário de 15 minutos após cinco tentativas incorretas e troca da própria senha, encerrando as sessões anteriores.
- Área de eventos com acesso por papel; a conta developer pode acessar todos os eventos.
- Criação e configuração editável de eventos e categorias.
- Cadastro geral de atletas, inscrição por evento em várias categorias, treinador e autorização de responsável quando menor.
- Gestão da inscrição antes da pesagem: correção do treinador, desistência justificada e reativação justificada por administrador, com histórico de auditoria.
- Pesagem com número único por evento, estados e histórico; busca restrita do fotógrafo.
- Rascunho e envio da pontuação individual dos juízes, com reabertura justificada pela coordenação.
- Súmula provisória e versões fechadas para impressão e download em PDF com as colunas **Nº, Nome do atleta, Treinador, Pontuação**. A coordenação informa a pontuação final, fecha a versão e pode reabrir com justificativa; versões anteriores permanecem consultáveis com hash de integridade.
- Ficha individual de inscrição para assinatura, com download em PDF, prazo de cancelamento e registro da conferência da assinatura.
- Auditoria de inclusão e alterações centrais.

## Interface (BoardUI + Anime.js)

- Componentes de interface vêm do **BoardUI** (copiados para `src/components/base` e `src/components/application`), com tokens semânticos em `src/styles/theme.css` e ajustes da marca em `src/styles/brand.css`. Não use cores literais nem classes de paleta crua nas telas.
- Tipografia: **Inter** para interface e **Barlow Condensed** para títulos, números de atleta e placares, via `next/font/google` em `src/app/layout.tsx`.
- Tema claro (padrão) e escuro controlados pela classe `.dark` em `<html>`. A preferência fica em `localStorage` na chave `boardui:theme` (`"light"` ou `"dark"`), lida pelo `ThemeToggle` do BoardUI; um script inline no layout evita o piscar no carregamento. O tema do sistema operacional não é consultado.
- A identidade visual de cada evento (FCCMF em vermelho, Armageddon em teal) é aplicada pela classe `.brand-fccmf` / `.brand-armageddon`, que sobrescreve a rampa `--color-accent-*` do BoardUI.
- O **Anime.js v4** é usado apenas em resposta a ações (pulso no envio de formulários, tremor no erro de login, confirmação do número na pesagem) com duração de 150–300 ms, desligado por `prefers-reduced-motion` e revertido no unmount via `src/components/motion/use-anime-scope.ts`.
- Peças compartilhadas em `src/components/ui` (`Field`, `SelectField`, `CheckField`, `SubmitButton`, `ConfirmSubmitButton`, `StatusPill`, `PageHeader`, `BrandPlate`, `ThemeControl`, `Disclosure`). Todas as telas são responsivas a partir de 360 px; abaixo de 768 px a navegação do evento usa barra inferior com até quatro itens e o painel "Mais".
- As prévias de impressão (súmula, ficha, comprovante e contingência) preservam as classes e dimensões A4 em `src/styles/print.css`.

## Instalação local

Requer Node.js `26.15.0` (a mesma versão do notebook) e PostgreSQL (Neon ou local). Não use dados reais em desenvolvimento.

1. `npm ci`
2. Copie `.env.example` para `.env.local` e configure o banco e `AUTH_PEPPER`. Não envie credenciais para o repositório ou chat.
3. `npm run db:generate` e `npm run db:migrate`.
4. A conta `pauloaraujodeveloper@gmail.com` já foi criada como developer global **somente na branch de desenvolvimento**. A senha temporária foi definida diretamente pelo proprietário; troque-a no primeiro acesso. Em um banco novo, execute `npm run admin:bootstrap` com `BOOTSTRAP_ADMIN_PASSWORD` no ambiente (6 a 256 caracteres). O script não redefine uma conta existente.
5. `npm run dev` e acesse `/entrar`.

## Banco Neon e hospedagem

- Organização Neon: `org-empty-bar-61808261`; projeto: `purple-sound-81843737` (`fccmfarmagedom`); banco: `neondb`.
- Branch principal `production`: `br-young-math-b6e6fgp5`. Branch de desenvolvimento: `br-flat-dust-b6ucc56c` (`development-fccmfarmagedom`). A migração inicial Drizzle foi aplicada nessa branch em 25/12/2026, com 14 tabelas no esquema `public` e registro no histórico `drizzle.__drizzle_migrations`. A branch de produção ainda não recebeu tabelas do aplicativo.
- Configure `DATABASE_URL` com a conexão **pooled** da branch usada pela aplicação e `DATABASE_DIRECT_URL` com a conexão **direct** da mesma branch para as migrações. Use a branch de desenvolvimento primeiro. Nunca envie essas URLs para o Git ou para o chat; mantenha-as em `.env.local` no computador e em variáveis de ambiente na hospedagem.
- O `.env.local` deste notebook aponta para a branch de desenvolvimento e contém `AUTH_PEPPER`. O fluxo autenticado foi ensaiado no serviço de teste; mantenha esse arquivo fora do Git.
- Projeto GuaraCloud: slug `fccmarmagedom`, ID `proj-fccmarmagedom-855b6971`. Esses identificadores são da hospedagem e não substituem o ID do projeto Neon.
- A conta da GuaraCloud pode ter um e-mail diferente do usado na Neon. O acesso entre os serviços depende da URL de conexão e das credenciais do banco, não dos e-mails das contas de administração.
- O Neon Auth já está provisionado no esquema `neon_auth`, mas não é utilizado pelo aplicativo. O login atual usa as tabelas próprias `users` e `sessions`, sem cadastro público, com senha forte e criação de usuários por administradores. Não crie a conta developer pelo cadastro público do Neon Auth.
- Antes de apontar a aplicação para produção, valide os fluxos na branch de desenvolvimento e só então planeje a promoção para a branch principal. A migração inicial já está aplicada na branch de desenvolvimento; não a repita manualmente. Não execute o bootstrap do administrador duas vezes nem coloque `BOOTSTRAP_ADMIN_PASSWORD` em variáveis permanentes da hospedagem.

### Publicação na GuaraCloud

O serviço web de teste `FCCMF Armageddon - Teste` está na GuaraCloud (ID `3db8153f-7e03-40ab-846c-fad1db275dfe`), conectado ao repositório `armagedomleandro/fccmfarmagedom`, branch `development`, Dockerfile e porta `3000`. Seu endereço público é `https://fccmf-armageddon-teste.guara.me/entrar`. O `Dockerfile` fixa a imagem oficial Node.js `26.15.0`; o `package.json`, `.nvmrc`, `.node-version` e CI usam a mesma versão. O serviço usa somente `DATABASE_URL` (pooled, branch de desenvolvimento do Neon) e `AUTH_PEPPER` como variáveis de execução; `/api/ready` retornou `ready` em 25/12/2026. O painel injeta `PORT` automaticamente; não cadastre `PORT` ou `NODE_ENV` manualmente. `DATABASE_DIRECT_URL` é usada somente no processo de migração, fora do serviço web. A produção permanece isolada enquanto os fluxos autenticados são validados.

## Pendências para um campeonato real

Ainda é necessário confirmar datas, locais, janelas, categorias, políticas de retenção e o regulamento oficial de pontuação/desempate. A pontuação final é informada manualmente pela coordenação. Execute um ensaio com a equipe real, inclusive impressão física, restauração de backup e carga simultânea antes de um campeonato real. O procedimento está em `docs/operacao.md`.

As telas usam colunas fluidas, navegação deslizável e formulários em uma coluna no celular. Tabelas extensas permitem rolagem horizontal dentro da própria tabela; a prévia da súmula preserva o formato A4 e pode ser deslocada lateralmente no celular. A entrada compacta o conteúdo em telas baixas, mas mantém a rolagem vertical quando o usuário aumenta o zoom ou abre o teclado.

O aplicativo está publicado para testes na GuaraCloud com a branch de desenvolvimento do Neon. A branch principal de banco permanece isolada e ainda não recebeu as tabelas do aplicativo.
