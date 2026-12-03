# Edumanager V2

Aplicação de gestão para um curso de redação preparatório para o ENEM, utilizada por uma professora para administrar alunos, turmas, notas e mensalidades.

Este repositório contém a reconstrução da V2. O repositório da V1 (`edumanager-fs`) é mantido separadamente e serve apenas como referência funcional e visual; não há compartilhamento de código, pacotes ou histórico entre os dois.

## Status

Em fase de documentação e definição arquitetural. Os projetos Next.js e NestJS ainda **não foram inicializados**; não há aplicação executável, migrations, dependências instaladas ou código de aplicação neste repositório.

A arquitetura aprovada está em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). As decisões de negócio, escopo e arquitetura e as pendências estão em [docs/DECISIONS.md](docs/DECISIONS.md).

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | Next.js + React + TypeScript |
| Backend | NestJS + TypeScript |
| Banco de dados | PostgreSQL |
| ORM | Prisma (somente no backend) |
| Comunicação | HTTP/JSON; Next.js como BFF |
| Autenticação | JWT emitido pelo NestJS, armazenado em cookie `httpOnly` pelo Next.js |
| Contratos | Schemas Zod compartilhados em `packages/contracts` |
| Gerenciador de pacotes | pnpm (monorepo com workspaces) |
| Testes | Vitest (unitário/integração) e Playwright (E2E) |
| CI | GitHub Actions |

As versões exatas serão verificadas e fixadas na fundação, considerando versões estáveis e compatibilidade entre as dependências.

## Arquitetura

- Frontend: `apps/web` (Next.js).
- Backend: `apps/api` (NestJS), aplicação independente.
- Contratos: `packages/contracts` (Zod).
- Monólito modular, sem microsserviços.
- Somente o NestJS acessa o PostgreSQL por meio do Prisma.

## Estrutura do monorepo

```text
edumanager-v2/
  apps/
    web/                  # Next.js: UI, BFF, sessão
    api/                  # NestJS: domínio, auth, Prisma, exports
  packages/
    contracts/            # Schemas Zod e tipos compartilhados
  e2e/                    # Testes Playwright
  docs/
    DECISIONS.md
    ARCHITECTURE.md
```

A estrutura detalhada de cada aplicação está em `docs/ARCHITECTURE.md`.

## Escopo

A V2 atende uma única professora/empresa, em instalação independente. O escopo inclui:

- cadastro de alunos e vínculo com turmas;
- turmas como agrupamentos operacionais persistentes de alunos por dia e horário;
- edições anuais do curso, com lançamento de notas por semana;
- histórico individual, análises de desempenho e boletim;
- mensalidade individual por aluno, geração mensal de cobranças e confirmação de pagamentos;
- dashboard financeiro com visões de competência e de caixa.

Não fazem parte do escopo: multi-tenancy, portal do aluno, múltiplos usuários ou RBAC, migração de dados da V1, pagamento online e cálculos proporcionais de mensalidade.

## Pré-requisitos

- Node.js LTS (versão exata definida na fundação).
- pnpm.
- PostgreSQL, local ou via Docker (versão definida na fundação).

## Instalação e execução

> Os comandos abaixo descrevem o fluxo **previsto**. Eles só se aplicam depois que os projetos forem inicializados na etapa de fundação. Nenhuma dependência foi instalada e nenhum projeto foi inicializado ainda.

1. Instale as dependências:

```bash
pnpm install
```

2. Suba o PostgreSQL (quando o `docker-compose.yml` da fundação existir):

```bash
docker compose up -d postgres
```

3. Configure as variáveis de ambiente de cada aplicação (veja a tabela abaixo).

4. Gere o client do Prisma e aplique as migrations no ambiente de desenvolvimento:

```bash
pnpm --filter api prisma generate
pnpm --filter api prisma migrate dev
```

5. Inicie o frontend e o backend:

```bash
pnpm dev
```

O frontend ficará disponível em `http://localhost:3000` e a API em `http://localhost:3001`, salvo ajuste na fundação.

## Variáveis de ambiente previstas

| Variável | Aplicação | Uso |
|---|---|---|
| `DATABASE_URL` | `apps/api` | Conexão com o PostgreSQL |
| `JWT_SECRET` | `apps/api` | Assinatura dos tokens JWT |
| `BACKEND_URL` | `apps/web` | URL interna da API NestJS |
| `ADMIN_EMAIL` | `apps/api` (seed) | E-mail da conta administrativa única |
| `ADMIN_PASSWORD` | `apps/api` (seed) | Senha inicial da conta administrativa |

Os nomes e a forma final de configuração serão confirmados na fundação, incluindo a mecânica de seed e redefinição de senha (pendência P8).

## Testes

O fluxo previsto é:

```bash
pnpm test          # unitários
pnpm test:e2e      # E2E com Playwright
```

Testes de integração usam PostgreSQL real. A estratégia completa está em `docs/ARCHITECTURE.md`.

## Deploy

Duas alternativas permanecem documentadas e ainda não decididas:

- Docker Compose self-host (web + api + PostgreSQL);
- Vercel para o frontend + host Node para a API + PostgreSQL gerenciado.

A escolha será feita quando o ambiente de hospedagem for definido.

## Documentação

- [docs/DECISIONS.md](docs/DECISIONS.md) — decisões de negócio, escopo e arquitetura, com contexto, impactos e pendências.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — arquitetura técnica aprovada.

## Próximos passos

1. Verificar versões estáveis e compatibilidade das dependências.
2. Criar a fundação do monorepo, sem implementar funcionalidades.
3. Definir o schema inicial e as migrations a partir das decisões registradas.
4. Implementar os módulos em fatias verticais, preservando as funcionalidades e a experiência da V1.
