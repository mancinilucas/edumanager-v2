# AGENTS.md — Instruções para agentes de IA

Fonte central de instruções para qualquer agente de IA (Claude Code, Codex, Cursor, Copilot e similares) que trabalhe neste repositório.

Este arquivo **não substitui** a documentação oficial e **não cria decisões**. Tudo aqui deriva de:

- [`README.md`](README.md) — escopo do produto e visão geral.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — arquitetura técnica aprovada.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — registro central de decisões e pendências.

Em caso de conflito entre este arquivo e os documentos oficiais, **os documentos oficiais prevalecem**. Se houver conflito ou ambiguidade real, pare e sinalize — não escolha silenciosamente.

---

## 1. Contexto e objetivo

O Edumanager V2 é uma aplicação de gestão para um curso de redação preparatório para o ENEM, usada por **uma única professora** para administrar alunos, turmas, notas e mensalidades.

- Atende uma única professora/empresa, em instalação independente.
- Banco novo, schema e migrations próprios; sem migração de dados da V1.
- A V1 (`edumanager-fs`) é referência **funcional e visual**, não arquitetural. Não há compartilhamento de código, pacotes ou histórico entre os repositórios, e código da V1 não deve ser copiado.
- Fora de escopo: multi-tenancy, portal do aluno, múltiplos usuários, RBAC, pagamento online, cálculos proporcionais de mensalidade.

**Status atual:** arquitetura aprovada; fundação implementada. Existem as aplicações Next.js (`apps/web`) e NestJS (`apps/api`) inicializadas, com dependências instaladas e sem Prisma, PostgreSQL, migrations, autenticação ou módulos de negócio. Não inicialize novos projetos, não instale dependências, não crie migrations e não implemente funcionalidades sem solicitação explícita e aprovação prévia.

---

## 2. Documentos de referência obrigatórios

Antes de qualquer decisão arquitetural, implementação de módulo, alteração de schema ou mudança de comportamento:

1. Leia [`docs/DECISIONS.md`](docs/DECISIONS.md) — decisões de negócio, escopo e arquitetura, e as pendências da seção 3.
2. Leia [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — arquitetura técnica aprovada.
3. Consulte o [`README.md`](README.md) — escopo do produto.

Não reabra decisões resolvidas sem solicitação explícita. Não trate pendências como decididas.

---

## 3. Stack e arquitetura aprovadas

| Camada | Tecnologia |
|---|---|
| Frontend | Next.js + React + TypeScript (`apps/web`) |
| Backend | NestJS + TypeScript (`apps/api`) |
| Banco de dados | PostgreSQL |
| ORM | Prisma, somente no backend (`apps/api`) |
| Comunicação | HTTP/JSON; Next.js como BFF |
| Autenticação | JWT emitido pelo NestJS, armazenado em cookie `httpOnly` pelo Next.js |
| Contratos | Schemas Zod compartilhados em `packages/contracts` |
| Gerenciador de pacotes | pnpm (workspaces) |
| Testes | Vitest (unitário/integração/contratos/componentes) e Playwright (E2E) |
| CI | GitHub Actions |

Características aprovadas:

- Monólito modular, **sem microsserviços**.
- Dois deployáveis independentes: `apps/web` e `apps/api`.
- Um único banco PostgreSQL; **somente o NestJS** acessa o banco, via Prisma.
- O navegador nunca chama a API diretamente; o Next.js atua como BFF.
- Conta administrativa única; sem `Role`, RBAC ou multi-tenancy.
- Versões exatas das dependências ainda não foram fixadas (ver pendências).

---

## 4. Organização do monorepo

```text
edumanager-v2/
  apps/
    web/                  # Next.js: UI, BFF, sessão
    api/                  # NestJS: domínio, auth, Prisma, exports
  packages/
    contracts/            # Schemas Zod e tipos compartilhados
  e2e/                    # Testes Playwright
  docs/                   # DECISIONS.md e ARCHITECTURE.md
```

Estrutura interna detalhada: seção 3 de `docs/ARCHITECTURE.md`. Não introduza novas pastas de topo, workspaces ou pacotes sem aprovação.

---

## 5. Responsabilidades por aplicação

| Aplicação | Faz | Não faz |
|---|---|---|
| `apps/web` | UI/UX, rotas, Server Components, formulários, validação de formulário, formatação, cookie de sessão, BFF, proxy de exportação | Regra de negócio, acesso a banco, Prisma, cálculo de indicadores |
| `apps/api` | Domínio, validação de entrada, autenticação, transações, Prisma/PostgreSQL, cobranças, análises, geração de arquivos, health check | Renderização de UI, sessão de navegador |
| `packages/contracts` | Schemas Zod e tipos compartilhados | Dependências de NestJS, Prisma ou Next.js |
| PostgreSQL | Persistência | — |

Regras de dependência no backend (seção 4.3 de `ARCHITECTURE.md`):

- Controllers dependem de services; services podem usar `PrismaService` e funções de domínio.
- `analytics` é somente leitura e depende das leituras de `students`, `classrooms` e `grades`; **ninguém depende de `analytics`**.
- `finance` usa o service de leitura de `students` para elegibilidade; **não acessa diretamente a tabela de alunos**.
- `exports` usa services de leitura de notas e alunos.

---

## 6. Convenções de código e organização

### 6.1 Backend (`apps/api`)

- Um módulo NestJS por domínio: `auth`, `editions`, `classrooms`, `students`, `grades`, `finance`, `analytics`, `exports`, `health`.
- Camadas (decisão A07): Controller fino, sem regra de negócio; Service com casos de uso, regras e transações; `PrismaService` centralizado; `domain/` para funções e regras puras, sem NestJS/Prisma; repository específico só quando houver benefício concreto.
- **Não criar repositories genéricos ou obrigatórios.** CRUD simples usa `PrismaService` diretamente no service. Consultas complexas podem ter arquivos específicos (`analytics.query.ts`, `finance.query.ts`).
- Regras puras devem ficar fora do NestJS e do Prisma, para teste isolado.
- Implementação canônica única das análises (A11): nada de lógica duplicada de tendência, distribuição, médias ou janela de risco.

### 6.2 Frontend (`apps/web`)

- Rotas e composição em `src/app/`; UI por domínio em `src/features/`; componentes compartilhados em `src/components/`; utilitários server-only em `src/lib/` (`api-client.ts` server-only, `session.ts`, `money.ts`, `dates.ts`).
- Server Components fazem leitura; Server Actions finas fazem mutação; Route Handlers fazem proxy de exportação. **Todos são apenas transporte** — a lógica permanece no NestJS.
- O frontend não importa `@prisma/client`, não lê o banco e não calcula indicadores de negócio.
- Após mutação, revalidar a rota (`revalidatePath`) conforme o padrão BFF.

### 6.3 Contratos (`packages/contracts`)

- Schemas Zod de entrada e de saída, uma única definição por contrato.
- O pacote não pode depender de NestJS, Prisma ou Next.js.
- Backend valida requisições com esses schemas; frontend valida formulários e parseia respostas com os mesmos schemas.

### 6.4 Convenções transversais documentadas

- **Dinheiro:** sempre inteiro em centavos (`monthlyFeeCents`, `amountCents`), nunca float.
- **Datas:** timezone de negócio `America/Sao_Paulo`; timestamps armazenados em UTC; `referenceMonth` no formato `YYYY-MM`.
- **Exclusão:** `Student` e `Classroom` usam desativação lógica via `deactivatedAt`; `Grade` usa hard delete; não há entidade `Payment`.
- **Identificadores do modelo:** em inglês, conforme os nomes documentados (`AdminUser`, `Edition`, `Classroom`, `Student`, `Grade`, `Charge`).
- **Idioma da documentação:** português.

### 6.5 Convenções não documentadas — não presumir

Não há decisão registrada para: lint/formatador (ESLint, Prettier, Biome), convenção de nomenclatura para o código em geral (além dos nomes de modelo documentados), padrão de mensagens de commit, política de branches, versões de Node/pnpm, localização de testes unitários, convenção de imports e idioma da interface do produto. **Não introduza ferramentas, configurações ou padrões novos por conta própria.** Ao surgir a primeira necessidade concreta, proponha a decisão ao responsável e aguarde aprovação. Quando existir código, siga o padrão local já estabelecido.

---

## 7. Padrões de implementação

- **BFF:** toda chamada do Next.js à API leva `Authorization: Bearer <JWT>`. O navegador não acessa a API, e o JWT fica em cookie `httpOnly`, `secure` em produção e `SameSite=Lax`.
- **Validação:** validar entrada com os schemas compartilhados nas duas pontas; nunca confiar apenas na validação do formulário.
- **Erros:** envelope único `{ error: { code, message, details? } }`; filtro global de exceções no NestJS; o `api-client` converte erros em `ActionResult` e trata `401` limpando o cookie e redirecionando ao login.
- **Rede:** timeouts e `AbortController` nas chamadas; **sem retry automático em mutações**.
- **Transações:** obrigatórias para geração de cobranças, lançamento em lote de notas e transições de edição.
- **Idempotência:** garantida pelas constraints de unicidade no banco (ex.: `(studentId, referenceMonth)` em `Charge`; `(studentId, editionId, week)` em `Grade`), não por checagem apenas em memória.
- **Jobs:** não há jobs em background nesta etapa; a geração de cobranças é manual.
- **Consultas analíticas:** somente leitura, com funções puras para os cálculos.

---

## 8. Regras de negócio que não podem ser alteradas por conveniência

Referência completa em `docs/DECISIONS.md` (D01–D09, A01–A12). Pontos mais sensíveis:

### 8.1 Edições e notas (D03, A08)
- Uma edição tem ano único e estado aberto/fechado; **no máximo uma edição aberta**.
- Lançamento de notas somente em edição aberta; edições fechadas são consulta e boletim.
- É permitido criar antecipadamente a edição do próximo ano, nascendo fechada.
- Nota pertence ao aluno e à edição/semana, não à turma; unicidade por aluno/edição/semana.
- **Sem entrega não existe registro; ausência nunca é zero.**
- Edição de nota é permitida; exclusão é hard delete com confirmação.

### 8.2 Alunos e turmas (D02, D07, A10)
- Turma é agrupamento operacional persistente, sem disciplinas/calendário, **sem `editionId`**.
- O aluno pode mudar de turma; notas continuam vinculadas ao aluno e à edição.
- Análises usam a turma **atual** do aluno; não há reconstrução histórica da composição da turma.
- Desativação é lógica e preserva notas e cobranças; alunos desativados ficam fora de novas cobranças e dos indicadores atuais.
- Excluir turma desativa a turma e desvincula os alunos (comportamento da V1).

### 8.3 Financeiro (D04, D05, A09)
- Mensalidade é individual por aluno, em centavos, podendo ser zero.
- Cobrança preserva o valor do momento da geração; alterações posteriores não a modificam.
- Geração do mês corrente é manual, idempotente, cria apenas faltantes e nunca altera cobranças existentes.
- Saída ou reativação no meio do mês geram cobrança integral; não há proporcionalidade.
- **Backfill de competências passadas nunca é automático:** exige prévia, seleção explícita dos alunos e confirmação da professora.
- Os quatro indicadores do dashboard são separados e não podem ser misturados: total da competência, pago na competência, em aberto na competência e caixa do mês (por data efetiva de pagamento, independente da competência). Inadimplência é indicador separado.

### 8.4 Análises (D08, A11)
- Tendência individual: últimas até 3 notas, primeira vs. última, diferença absoluta < 10 é estável, menos de 2 notas não tem tendência.
- Distribuição da turma por nota: até 600, 601–800 e acima de 800, com rótulo explícito.
- Janela de risco: as 3 semanas distintas mais recentes com ao menos uma nota no escopo turma/edição.
- Alunos em atenção: média individual < 600 na janela; ausência de nota não é zero.
- Escopo sempre por edição; turma atual; desativados fora dos indicadores atuais.
- Resultados visíveis da V1 são preservados por testes de ouro.

---

## 9. Segurança, validação e tratamento de erros

- O NestJS é o provedor de identidade; guard global com apenas login e health públicos.
- Rate limiting no login; hash de senha com argon2id ou bcrypt, conforme compatibilidade verificada na fundação.
- `proxy.ts` protege rotas por presença de cookie; a validação real do token é sempre do NestJS.
- Sem CORS no caminho normal; no self-host, somente o `web` expõe porta.
- Segredos e credenciais fora do repositório; variáveis previstas: `DATABASE_URL`, `JWT_SECRET`, `BACKEND_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (nomes finais e mecânica de seed são pendência P8).
- Não registrar segredos, tokens ou senhas em logs.
- Mensagens de erro para o usuário sem vazar detalhes internos; detalhes técnicos ficam nos logs do backend.

---

## 10. Testes e CI

- **Um único runner: Vitest.** Não introduza outro framework sem aprovação.
- Unitário: regras de domínio, services com `PrismaService` mockado, pipes e guards.
- Integração: módulos NestJS + **PostgreSQL real** + migrations + constraints (`@nestjs/testing` + Supertest), com limpeza entre testes.
- Contratos: schemas Zod compartilhados.
- Componentes: formulários, modais e estados de erro (Testing Library).
- E2E: Playwright — login, aluno, notas, cobranças, análises e exportação.
- CI no GitHub Actions com serviço PostgreSQL: lint, typecheck, unitários, integração, build e E2E críticos.
- Toda mudança de comportamento deve vir acompanhada de teste no nível adequado. Não reporte como concluído o que não foi testado.

---

## 11. Processo antes de alterações estruturais

Alterações estruturais incluem, no mínimo: schema Prisma, migrations, novas entidades/tabelas/campos, novo módulo ou aplicação, novos pacotes/workspaces, nova dependência, mudança de contrato compartilhado, mudança de autenticação, mudança de convenção de pastas, alteração de regra de negócio e decisão de deploy.

Antes de executá-las:

1. **Ler** os três documentos oficiais.
2. **Analisar** o código existente antes de modificar — verificar se a estrutura, o contrato e o padrão já existem.
3. **Verificar** se a mudança está coberta por uma decisão (D/A) ou é uma pendência (P2, P5, P7, P8, P9 ou itens abertos).
4. **Apresentar um plano** ao responsável: arquivos afetados, impacto, trade-offs, riscos, estratégia de testes e o que muda nas decisões/documentos. Aguardar aprovação explícita.
5. Implementar a menor mudança que atenda ao escopo aprovado, com testes.
6. Informar o que foi alterado, o que foi testado e quais resultados foram obtidos.

Não registre novas decisões em `DECISIONS.md` sem autorização. Decisões identificadas como pendentes só são fechadas no módulo correspondente e por decisão explícita do responsável.

---

## 12. Restrições arquiteturais e decisões imutáveis sem aprovação

Não altere, contorne ou "melhore" sem autorização explícita:

- Separação Next.js (web/BFF) + NestJS (domínio) + PostgreSQL; sem fullstack Next.js nem microsserviços.
- Somente o NestJS acessa o banco, via Prisma; frontend nunca importa Prisma nem consulta o banco.
- Monorepo pnpm com `apps/web`, `apps/api` e `packages/contracts`.
- Contratos Zod compartilhados como única definição de entrada/saída.
- Autenticação por JWT emitido pelo NestJS, cookie `httpOnly`, sem Auth.js, sem `Role`, sem RBAC.
- Conta administrativa única; sem multi-tenancy, sem `organizationId`/`tenantId`.
- Modelo de dados: `Classroom` sem `editionId`; sem entidade `Payment`; sem tabela de semanas; sem histórico de matrícula; `Grade` com hard delete; `Student`/`Classroom` com `deactivatedAt`.
- Geração manual e idempotente de cobranças; backfill sempre com prévia e confirmação.
- Implementação canônica única das análises.
- Vitest como único runner e PostgreSQL real nos testes de integração.
- Ações em lote e geração de cobranças em transação.
- Nada de jobs em background nesta etapa.

Qualquer necessidade real de mudar uma dessas decisões deve ser apresentada com justificativa, impacto e alternativas, e aprovada antes da implementação.

---

## 13. Pendências e lacunas — não decidir sozinho

Pendências registradas (seção 3 de `DECISIONS.md`):

| ID | Pendência |
|---|---|
| P2 | Confirmação de pagamento pode usar valor diferente da cobrança? (se sim, `paidAmountCents` opcional em `Charge`) |
| P5 | Edição fechada pode ser reaberta? Fechar/abrir é atômico? |
| P7 | Ao reativar um aluno, o vínculo com a turma anterior é mantido? |
| P8 | Mecânica do seed e reset de senha administrativa |
| P9 | Mecânica e UX do backfill de competências passadas |
| — | Ambiente definitivo de hospedagem |
| — | Versões exatas das dependências |
| — | Compatibilidade do Vitest com NestJS, decorators, metadata e `@nestjs/testing` |

Lacunas adicionais identificadas ao consolidar estas instruções (não decididas na documentação):

- Lint/formatador e regras de estilo.
- Padrão de commits, branches e versionamento.
- Versões de Node.js e pnpm.
- Localização e nomenclatura de testes unitários.
- Idioma dos identificadores fora do modelo de dados.
- Idioma da interface do produto.

Ao encontrar qualquer uma dessas situações, **pare e sinalize**; proponha opções com prós e contras, mas não implemente uma escolha não aprovada.
