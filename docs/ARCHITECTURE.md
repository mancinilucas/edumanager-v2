# Arquitetura — Edumanager V2

**Status:** arquitetura aprovada em 2026-12-03. Fundação implementada (apps/web e apps/api inicializados, sem Prisma/PostgreSQL, autenticação ou módulos de negócio).
**Decisões e pendências:** [DECISIONS.md](DECISIONS.md).
**Escopo do produto:** [README.md](../README.md).

Este documento descreve a arquitetura técnica aprovada. Não contém código de aplicação, migrations ou instruções de implementação.

---

## 1. Visão geral

```text
Navegador
   │ HTTPS (mesma origem, cookie httpOnly)
   ▼
Next.js (apps/web) ── HTTP/JSON + Bearer JWT ──► NestJS (apps/api) ── Prisma ──► PostgreSQL
   │                                                   │
   └─ UI, RSC, Server Actions (BFF), exports           └─ domínio, auth, validação, transações
```

Características:

- Monólito modular, sem microsserviços.
- Duas aplicações deployáveis de forma independente: `apps/web` e `apps/api`.
- Um único banco PostgreSQL.
- Somente o NestJS acessa o banco, por meio do Prisma.
- O Next.js atua como BFF: o navegador não chama a API diretamente.
- Contratos compartilhados em `packages/contracts`.
- Conta administrativa única, sem RBAC e sem multi-tenancy.

---

## 2. Responsabilidades

| Aplicação | Responsabilidades | Não faz |
|---|---|---|
| `apps/web` (Next.js) | UI/UX, rotas, Server Components, formulários, validação de formulário, formatação, cookie de sessão, BFF, proxy de exportação | Regra de negócio, acesso a banco, Prisma, cálculo de indicadores |
| `apps/api` (NestJS) | Domínio, validação de entrada, autenticação, transações, Prisma/PostgreSQL, cobranças, análises, geração de arquivos, health check | Renderização de UI, sessão de navegador |
| `packages/contracts` | Schemas Zod e tipos compartilhados | Dependências de NestJS, Prisma ou Next.js |
| PostgreSQL | Persistência | — |

---

## 3. Organização do monorepo

```text
edumanager-v2/
  pnpm-workspace.yaml
  package.json
  apps/
    web/                          # Next.js
      src/
        app/                      # rotas e composição
          (auth)/login/
          (app)/layout.tsx
          (app)/dashboard/
          (app)/students/
          (app)/classrooms/
          (app)/editions/
          (app)/finance/
          api/exports/grades/
          api/health/
        features/                 # UI por domínio
          auth/
          students/
          classrooms/
          editions/
          grades/
          finance/
          analytics/
        components/
          ui/
          layout/
        lib/
          api-client.ts           # server-only: fetch para a API
          session.ts              # cookie de sessão
          money.ts
          dates.ts
        styles/globals.css
        proxy.ts                  # Next 16
      Dockerfile
    api/                          # NestJS
      src/
        main.ts
        app.module.ts
        common/
          filters/
          guards/
          pipes/
          decorators/
        prisma/
          prisma.module.ts
          prisma.service.ts
        modules/
          auth/
          editions/
          classrooms/
          students/
          grades/
          finance/
          analytics/
          exports/
          health/
      prisma/
        schema.prisma
        migrations/
        seed.ts
      test/
      Dockerfile
  packages/
    contracts/
      src/
        auth.ts
        editions.ts
        classrooms.ts
        students.ts
        grades.ts
        finance.ts
        analytics.ts
        common.ts
        index.ts
  e2e/
  docs/
```

O monorepo usa pnpm workspaces. As duas aplicações continuam deployáveis separadamente. Os contratos são consumidos pelo frontend e pelo backend.

---

## 4. Backend: módulos e camadas

### 4.1 Módulos

| Módulo | Responsabilidade |
|---|---|
| `auth` | Login, JWT, guards, conta administrativa |
| `editions` | Criar/listar edições, abrir/fechar, garantir uma única aberta e ano único |
| `classrooms` | CRUD, desativação, desvínculo de alunos, listagem de ativos |
| `students` | CRUD, busca, desativação/reativação, mensalidade, turma atual, histórico |
| `grades` | Lançamento individual e em lote, edição, hard delete, validação de semana/nota/edição aberta |
| `finance` | Geração de cobranças, listagem, confirmação de pagamento, indicadores e inadimplência |
| `analytics` | Estatísticas individuais, tendência, desempenho da turma, distribuição, alunos em atenção, boletim |
| `exports` | CSV/XLSX de notas por aluno e por turma |
| `health` | Liveness/readiness |
| `common` | Filtros, pipes, guards, decorators, interceptors |

### 4.2 Camadas

| Camada | Papel | Observação |
|---|---|---|
| Controller | Recebe HTTP, valida o contrato, devolve resposta | Fino; sem regra de negócio |
| Service | Casos de uso, regras e transações | Núcleo do módulo |
| `PrismaService` | Acesso ao Prisma | Centralizado, somente no NestJS |
| Domain | Funções e regras puras | Sem NestJS/Prisma; testável isoladamente |
| Repository | Acesso específico a dados | Opcional; só para consultas complexas ou isolamento real |

Não há repositories genéricos ou obrigatórios. CRUD simples usa `PrismaService` diretamente no service. Consultas complexas — análises, dashboards, relatórios — podem ter arquivos específicos, como `analytics.query.ts` ou `finance.query.ts`.

### 4.3 Dependências entre módulos

- Controllers dependem de services.
- Services podem usar `PrismaService` e funções de domínio.
- `analytics` é somente leitura e depende das leituras de `students`, `classrooms` e `grades`; ninguém depende de `analytics`.
- `finance` usa o service de leitura de `students` para elegibilidade, sem acessar diretamente a tabela de alunos.
- `exports` usa services de leitura de notas e alunos.

---

## 5. Comunicação entre Next.js e NestJS

### 5.1 Padrão BFF

- O navegador fala apenas com o Next.js, na mesma origem.
- O servidor Next.js chama o NestJS por HTTP/JSON interno.
- Toda chamada leva `Authorization: Bearer <JWT>`.
- O Next.js não acessa o banco e não contém regra de negócio.

### 5.2 Operações

| Operação | Caminho |
|---|---|
| Leitura de página | Server Component → `api-client.ts` → API |
| Mutação | Server Action fina → `api-client.ts` → API → `revalidatePath` |
| Exportação | Route Handler do Next.js → API → stream do arquivo |
| Health | Route Handler/health check → API |

Server Actions e Route Handlers são apenas transporte. A lógica permanece no NestJS.

### 5.3 Contratos

- `packages/contracts` define schemas Zod de entrada e saída.
- O backend valida as requisições com esses schemas.
- O frontend valida formulários e parseia as respostas com os mesmos schemas.
- O pacote não depende de NestJS, Prisma ou Next.js.

### 5.4 Erros, timeouts e segurança de rede

- Envelope único: `{ error: { code, message, details? } }`.
- O NestJS possui filtro global de exceções.
- O `api-client` converte os erros em `ActionResult` e trata `401` limpando o cookie e redirecionando ao login.
- Timeouts e `AbortController` nas chamadas; sem retry automático em mutações.
- No self-host, a API não é exposta publicamente; apenas o `web` expõe porta.
- Sem CORS no caminho normal. Se um cliente externo passar a chamar a API, uma allowlist explícita será configurada.

---

## 6. Autenticação

- O NestJS é o provedor de identidade.
- `POST /v1/auth/login` valida email/senha da única conta administrativa e emite JWT.
- O Next.js grava o JWT em cookie `httpOnly`, `secure` em produção e `SameSite=Lax`.
- O NestJS aplica um guard global; apenas login e health são públicos.
- `proxy.ts` protege rotas por presença de cookie; a validação real do token é sempre do NestJS.
- `401` limpa o cookie e redireciona para o login.
- Rate limiting no login.
- Hash de senha com argon2id ou bcrypt, conforme compatibilidade verificada na fundação.
- Sem Auth.js, sem `Role`, sem RBAC e sem cadastro público.
- A conta é criada por seed/CLI administrativo. A mecânica de seed e redefinição de senha é a pendência P8.

---

## 7. Persistência e modelo de dados

### 7.1 Prisma e PostgreSQL

- Prisma e migrations ficam em `apps/api`.
- `PrismaService` centraliza a conexão.
- `prisma migrate dev` no desenvolvimento; `prisma migrate deploy` no deploy.
- Migrations executadas em job/serviço separado, antes do start da API.
- Transações para geração de cobranças, lançamento em lote e transições de edição.
- Timezone de negócio `America/Sao_Paulo`; timestamps armazenados em UTC.
- Sem jobs em background nesta etapa; a geração de cobranças é manual.

### 7.2 Entidades

| Entidade | Campos essenciais | Regras |
|---|---|---|
| `AdminUser` | id, email único, passwordHash, name, timestamps | Conta administrativa única |
| `Edition` | id, year único, status aberto/fechado, timestamps | Uma única edição aberta; ano único |
| `Classroom` | id, name, timestamps, `deactivatedAt` | Persistente entre edições; sem `editionId` |
| `Student` | id, name, age?, email?, studentContact?, guardianContact?, educationLevel?, monthlyFeeCents, classroomId?, timestamps, `deactivatedAt` | Mensalidade individual em centavos; turma atual; desativação lógica |
| `Grade` | id, studentId, editionId, week, score, timestamps | Única por aluno/edição/semana; hard delete |
| `Charge` | id, studentId, referenceMonth, amountCents, dueDate, status, paidAt?, timestamps | Única por aluno/mês; única entidade financeira |

### 7.3 Restrições

- `Edition.year` único.
- Índice único parcial para garantir no máximo uma edição aberta.
- `Grade.score` entre 0 e 1000.
- `Student.monthlyFeeCents` e `Charge.amountCents` não negativos.
- `Charge.referenceMonth` no formato `YYYY-MM`.
- `Charge.dueDate` no dia 10 do mês de referência.
- Unicidade `(studentId, editionId, week)` em `Grade`.
- Unicidade `(studentId, referenceMonth)` em `Charge`.
- `Classroom` sem `editionId`.
- Não há entidade `Payment`, tabela de semanas ou histórico de matrícula.
- `Student` e `Classroom` usam `deactivatedAt` para desativação lógica.
- `Grade` não usa soft delete.
- `Charge` não é apagada pela geração; cobranças existentes são preservadas.

---

## 8. Regras de domínio

### 8.1 Edições

- Ano único; apenas uma edição aberta.
- Lançamento de notas somente em edição aberta.
- Edições fechadas preservam o histórico e permitem consulta e boletim.
- É permitido criar antecipadamente a edição do próximo ano; ela nasce fechada.
- A reabertura de edição fechada e a atomicidade de fechar/abrir são a pendência P5.

### 8.2 Alunos e turmas

- O aluno é cadastrado e vinculado a uma turma.
- A turma é um agrupamento operacional persistente, independente da edição.
- O aluno pode mudar de turma; as notas continuam vinculadas ao aluno e à edição.
- A turma atual determina a atribuição nas análises.
- A desativação é lógica; notas e cobranças são preservadas.
- Alunos desativados não participam de novas cobranças nem das médias atuais.
- Registros históricos continuam disponíveis.
- A exclusão de turma desativa a turma e desvincula os alunos, preservando o comportamento da V1.
- O vínculo com a turma ao reativar é a pendência P7.

### 8.3 Notas

- Relação com aluno e edição, não com turma.
- Semana é um número sequencial dentro da edição.
- Sem entrega, não existe registro; ausência não é zero.
- Lançamento e edição são permitidos; exclusão é hard delete com confirmação.
- Unicidade por aluno, edição e semana.

### 8.4 Cobranças

**Geração normal — mês corrente:**

- Manual, disparada pela professora.
- Elegível quando `monthlyFeeCents > 0` e `deactivatedAt` é nulo ou ocorreu dentro do mês corrente.
- Idempotente pela unicidade `(studentId, referenceMonth)`.
- Cria apenas cobranças ausentes; nunca altera as existentes.
- Saída no meio do mês gera cobrança integral.
- Reativação no mês gera cobrança integral.
- Não gera nada para meses anteriores.

**Backfill — competências passadas:**

- Sempre exige prévia, seleção explícita dos alunos e confirmação da professora.
- Nunca é automático e nunca é disparado por reativação.
- O sistema bloqueia situações comprovadamente inválidas:
  - competência anterior ao mês de cadastro;
  - competência posterior ao mês da última desativação, quando o aluno está inativo hoje.
- Para qualquer competência cuja elegibilidade histórica não possa ser comprovada, apresenta aviso explícito e exige confirmação. Isso inclui alunos ativos hoje e alunos inativos com reativações anteriores.
- A ausência de bloqueio não significa elegibilidade comprovada.
- Cobranças existentes são ignoradas e nunca alteradas.
- A criação é idempotente.
- O valor é integral, sem proporcionalidade.

**Limitação conhecida:** `deactivatedAt` registra apenas a última desativação. Reativações anteriores apagam a informação de períodos de inatividade. Por isso o backfill não pode ser automático. Se forem necessários backfill automático, auditoria de períodos ativos ou relatórios históricos, será preciso introduzir histórico mínimo de períodos de status; isso não é antecipado nesta versão. A mecânica/UX do backfill é a pendência P9.

**Cenários:**

| Cenário | Comportamento |
|---|---|
| Mês corrente, aluno ativo | Gera automaticamente |
| Mês corrente, desativado antes do mês | Não gera |
| Mês corrente, desativado durante o mês | Gera integral |
| Mês corrente, reativado durante o mês | Gera integral |
| Mês corrente, reexecução | Cria faltantes; preserva existentes |
| Competência anterior ao cadastro | Bloqueado |
| Competência posterior à última desativação de aluno inativo hoje | Bloqueado |
| Competência passada, aluno ativo hoje | Prévia + aviso + seleção + confirmação |
| Competência passada, aluno inativo hoje, mês anterior ou igual à última desativação | Prévia + aviso + seleção + confirmação |
| Reativação | Nenhuma cobrança automática |
| Cobrança existente em qualquer modo | Preservada; nunca alterada |

### 8.5 Dashboard financeiro

| Indicador | Definição |
|---|---|
| Total da competência M | Soma das cobranças com `referenceMonth = M`, independentemente do status |
| Pago na competência M | Soma das cobranças com `referenceMonth = M` e status pago |
| Em aberto na competência M | Soma das cobranças com `referenceMonth = M` e status pendente |
| Caixa do mês M | Soma das cobranças pagas com data efetiva de pagamento dentro do mês M, independentemente da competência |

Indicador separado: inadimplência = cobranças pendentes com vencimento anterior a hoje.

Os indicadores não são misturados. A possibilidade de confirmar pagamento com valor diferente da cobrança é a pendência P2; se adotada, `Charge` recebe `paidAmountCents` opcional, sem nova entidade.

---

## 9. Análises de desempenho

Implementação canônica única, no NestJS:

- **Individual:** total, média, maior e menor nota; tendência pelas últimas até 3 notas, comparando a primeira com a última e usando tolerância de 10.
- **Turma:** total de notas, média das notas, médias semanais com contagem, distribuição das notas por faixa (até 600, 601–800, acima de 800) e alunos em atenção.
- **Janela de risco:** as 3 semanas distintas mais recentes com pelo menos uma nota no escopo da turma e da edição.
- **Alunos em atenção:** média individual < 600 na janela; ausência de nota não é zero.
- **Escopo:** sempre por edição; turma atual do aluno; alunos desativados fora dos indicadores atuais.
- **Boletim:** histórico de notas por edição, estatísticas individuais e exportação.
- **Endpoint duplicado da V1:** não será reimplementado.
- **Preservação:** testes de ouro com dados equivalentes aos da V1 garantem os resultados visíveis.

---

## 10. Testes e CI

| Nível | Escopo | Ferramentas |
|---|---|---|
| Unitário | Regras de domínio, services com `PrismaService` mockado, pipes e guards | Vitest |
| Integração | Módulos NestJS + PostgreSQL real + migrations + constraints | Vitest + `@nestjs/testing` + Supertest |
| Contratos | Schemas Zod compartilhados | Vitest |
| Componentes | Formulários, modais e estados de erro | Vitest + Testing Library |
| E2E | Login, aluno, notas, cobranças, análises e exportação | Playwright |
| CI | Lint, typecheck, unitários, integração, build e E2E críticos | GitHub Actions com serviço PostgreSQL |

Decisões:

- Um único runner: Vitest.
- Testes de integração usam PostgreSQL real, com migrations aplicadas e limpeza entre testes.
- A compatibilidade do Vitest com NestJS, decorators, metadata e `@nestjs/testing` será validada na fundação. Se houver impedimento técnico concreto, será apresentada justificativa antes de trocar a ferramenta.

---

## 11. Deploy

Duas alternativas documentadas; a decisão será tomada quando o ambiente de hospedagem for definido.

### 11.1 Docker Compose self-host

- Serviços: `web`, `api`, `postgres` e job `migrate`.
- Apenas `web` expõe porta; `api` e `postgres` ficam na rede interna.
- Volume do PostgreSQL, backup via `pg_dump` documentado, health checks e restart policies.
- Mais aderente a instalações independentes.

### 11.2 Vercel + PostgreSQL gerenciado

- `web` na Vercel; `api` em host Node; PostgreSQL gerenciado.
- `BACKEND_URL` no ambiente do web; `DATABASE_URL` e `JWT_SECRET` no ambiente da API.
- A API fica pública, mas protegida por JWT.
- Atenção a cold starts e timeouts em exportações.

Em ambos os casos: migrations antes do start da API, health checks e segredos fora do repositório.

---

## 12. Restrições e trade-offs

- **Dois deployáveis:** separação explícita e backend reutilizável, com mais operação que uma aplicação fullstack.
- **BFF:** JWT fora do navegador, sem CORS e uma única origem, com um salto interno adicional.
- **Monorepo:** contratos compartilhados, CI único e mudanças atômicas, com builds Docker considerando o workspace.
- **`deactivatedAt` + backfill explícito:** simples e sem histórico, mas depende da conferência da professora para competências passadas.
- **Hard delete de notas:** simples e alinhado a “ausência = sem entrega”, sem auditoria de exclusões.
- **Geração manual de cobranças:** sem scheduler ou jobs, dependente da operação mensal.
- **Sem multi-tenancy, RBAC ou portal do aluno:** adequado à escala atual; comercialização futura será por instalações independentes.
- **Versões não fixadas:** serão verificadas na fundação, considerando versões estáveis e compatibilidade.
