# Decisões — Edumanager V2

> Registro central das decisões de negócio, escopo e arquitetura da V2.
> Decisões resolvidas não devem ser reabertas sem solicitação explícita.
> Cada decisão registra contexto, decisão e impactos relevantes.
> Pendências ainda não resolvidas estão na seção 3.
> Detalhes técnicos de implementação ficam em [ARCHITECTURE.md](ARCHITECTURE.md).

**Última atualização:** 2026-12-03
**Status do projeto:** arquitetura aprovada; fundação implementada (apps/web e apps/api inicializados, sem Prisma/PostgreSQL, autenticação ou módulos de negócio).

---

## 1. Decisões de negócio e escopo

### D01 — Escopo e implantação — resolvida

**Contexto:** aplicação para uma única professora/empresa, sem multi-tenancy, com possibilidade futura de comercialização como instalações independentes.

**Decisão:**
- A V2 atende uma única professora/empresa, em instalação independente.
- Banco de dados novo, com schema e migrations próprios.
- Sem migração dos dados da V1.
- Sem convivência entre APIs antigas e novas.
- Sem multi-tenancy, organização, membership, `organizationId`, `tenantId` ou isolamento de dados entre empresas.
- A possibilidade futura de comercialização é tratada como instalações independentes, com a mesma base de código e banco/configuração próprios. Não antecipar arquitetura multi-tenant.
- A V1 é referência funcional e visual, não uma arquitetura a ser preservada.

**Fora de escopo:**
- Portal do aluno, login de aluno e responsáveis.
- Secretários, professores parceiros, múltiplos usuários, convites e RBAC.
- Pagamento online, juros, multas, descontos automáticos e conciliação bancária.
- Cálculo proporcional ou rateio de mensalidade.
- Reconstrução do histórico de composição das turmas.

**Impactos:** não há campos de organização/tenant; a conta administrativa é única; cada instalação possui banco e configuração próprios.

---

### D02 — Turmas e matrícula — resolvida

**Contexto:** turma é um agrupamento operacional de alunos que frequentam aula no mesmo dia e horário.

**Decisão:**
- Turmas têm tipicamente 10 a 15 alunos.
- A turma não possui disciplinas, calendário, avaliações ou outras informações acadêmicas.
- O fluxo é: cadastrar o aluno e vinculá-lo a uma turma.
- Não criar entidades ou relacionamentos adicionais para turmas sem necessidade concreta de negócio.
- As turmas são agrupamentos operacionais persistentes, independentes das edições do curso.
- Não há `editionId` em `Classroom`.
- O aluno pode mudar de turma; suas notas continuam vinculadas ao aluno e à edição, não à turma.
- As análises de turma consideram a composição atual da turma, conforme as decisões anteriores.

**Impactos:** turmas persistem entre edições; a turma atual determina a atribuição nas análises; não há reconstrução histórica da composição.

---

### D03 — Notas e edições — resolvida

**Contexto:** o curso funciona aproximadamente de fevereiro ao início de novembro, com uma oportunidade de redação por semana.

**Decisão — notas:**
- A entrega é opcional.
- A semana é uma etapa sequencial do curso (Semana 1, 2, 3…); a correspondência com datas é controlada pela professora fora do sistema.
- Sem entrega, não existe registro de nota naquela semana. Ausência não é nota zero.
- A nota pertence ao aluno e à semana/edição do curso, não à turma.
- As notas alimentam histórico individual, evolução, tendência, médias e boletim.
- Mudança de turma preserva o histórico individual.
- A turma atual determina em qual turma o aluno é contabilizado nas análises: as notas históricas passam a contar para a turma nova e deixam de contar para a anterior.
- Análises consideram apenas notas efetivamente registradas.
- Não inventar regras estatísticas ou acadêmicas adicionais sem necessidade.

**Decisão — edições:**
- O curso é organizado por edições anuais.
- Cada edição representa um ano e contém as semanas e notas daquele ano.
- Uma edição possui **ano único** e estado **aberta** ou **fechada**.
- Apenas uma edição pode estar aberta para lançamento de notas.
- Edições fechadas preservam o histórico e permitem consulta e emissão de boletins.
- Não permitir duas edições para o mesmo ano; ao tentar criar uma edição existente, o sistema deve informar que ela já existe.
- É permitido criar antecipadamente a edição do próximo ano, sem restrição que impeça a preparação do fluxo.
- A modelagem aprovada é uma entidade simples de edição com ano e estado; não são necessários status adicionais.

**Impactos:** nota é única por aluno, edição e semana; edições fechadas são somente consulta para lançamento; a reabertura de edição continua pendente (P5).

---

### D04 — Mensalidades e cobranças — resolvida

**Contexto:** cada aluno possui um valor individual de mensalidade, e a cobrança é a única entidade financeira necessária.

**Decisão:**
- Cada aluno possui um valor individual de mensalidade, definido no cadastro, não pela turma.
- O valor pode ser integral, social, bolsa parcial ou zero (bolsa integral).
- No início de cada mês, a professora gera as cobranças dos alunos que possuem mensalidade.
- O vencimento é até o dia 10 de cada mês.
- A cobrança preserva o valor da mensalidade no momento em que foi gerada; alterações posteriores não modificam cobranças anteriores.
- Alunos com mensalidade R$ 0,00 não geram cobranças e não precisam de confirmação mensal.
- A mensalidade é integral independentemente de o aluno entrar ou sair no meio do mês; não há cálculo proporcional.
- Aluno que sai no meio do mês continua responsável pela cobrança integral daquele mês.
- Quando o pagamento é realizado, a professora confirma o mês pago e a cobrança passa a constar como paga.
- O dashboard e o financeiro utilizam registros de cobrança/pagamento, não estimativas baseadas na quantidade atual de alunos.
- A cobrança é a única entidade financeira necessária; não há entidade de pagamento separada.

**Impactos:** cobranças preservam o valor histórico; a geração é idempotente; a confirmação de pagamento com valor diferente da cobrança continua pendente (P2); a mecânica do backfill de competências passadas continua pendente (P9).

---

### D05 — Dashboard financeiro — resolvida

**Contexto:** a V1 misturava indicadores baseados em data de pagamento. A V2 precisa distinguir competência e caixa.

**Decisão:** o dashboard apresenta quatro indicadores separados:

- **Total da competência M:** soma das cobranças com `referenceMonth = M`, independentemente do status.
- **Pago na competência M:** soma das cobranças com `referenceMonth = M` e status pago.
- **Em aberto na competência M:** soma das cobranças com `referenceMonth = M` e status pendente.
- **Caixa do mês M:** soma das cobranças pagas com data efetiva de pagamento dentro do mês M, independentemente da competência.

A inadimplência é um indicador separado: cobranças pendentes com vencimento anterior a hoje.

**Impactos:** os indicadores não são misturados; um pagamento de competência anterior aparece no caixa do mês em que foi pago e na competência original, sem duplicar a mesma visão. **P1 resolvida.**

---

### D06 — Acesso — resolvida

**Contexto:** a operação é realizada por uma única professora.

**Decisão:**
- A V2 mantém uma única conta administrativa.
- A criação inicial pode ser feita por seed ou script de administração diretamente no banco.
- Não há múltiplos usuários, convites, RBAC ou gestão de equipe neste momento.

**Impactos:** não há `Role`; todos os acessos autenticados pertencem à única conta administrativa. A mecânica do seed e redefinição de senha continua pendente (P8).

---

### D07 — Desativação e exclusão de alunos — resolvida

**Contexto:** a exclusão de alunos deve preservar histórico.

**Decisão:**
- A exclusão de alunos é lógica (soft delete).
- O sistema deve preservar cadastro, histórico de notas e histórico de cobranças/pagamentos.
- O aluno pode ser desativado e reativado posteriormente.
- Alunos desativados não participam da geração de novas cobranças nem das médias atuais das turmas.
- Registros históricos de alunos desativados continuam disponíveis para consulta e auditoria.
- Exclusão de aluno não apaga notas nem cobranças em cascata.
- A exclusão de turma mantém o comportamento de desativação já existente na V1.

**Impactos:** o estado é representado por `deactivatedAt`; não há histórico de matrículas. O comportamento do vínculo com a turma ao reativar continua pendente (P7).

---

### D08 — Análises de desempenho — resolvida

**Contexto:** as análises da V1 devem ser preservadas, mas havia lógicas divergentes.

**Decisão:**
- As funcionalidades de análise da V1 devem ser preservadas, incluindo:
  - evolução individual das notas;
  - tendência de subida, queda ou estabilidade;
  - análise de desempenho da turma;
  - faixas de distribuição das notas;
  - indicadores de alunos que precisam de atenção;
  - boletim com histórico de notas.
- Os cálculos existentes na V1 são a referência funcional.
- Funcionalidades podem ser melhoradas, mas não removidas sem aprovação.
- Novos critérios de risco, faixas ou tendências exigem proposta e justificativa antes de serem adotados.
- A implementação canônica é única:
  - tendência individual: últimas até 3 notas; primeira vs. última; diferença absoluta < 10 é estável; menos de 2 notas não tem tendência;
  - distribuição da turma: por nota, em faixas de até 600, 601–800 e acima de 800, com rótulo explícito de que é distribuição das notas;
  - janela “últimas 3 semanas”: as 3 semanas distintas mais recentes com pelo menos uma nota no escopo da turma e da edição;
  - alunos em atenção: média individual < 600 nessa janela; ausência de nota não é zero;
  - médias: média das notas, com rótulos claros;
  - escopo sempre por edição; turma atual do aluno; alunos desativados fora dos indicadores atuais;
  - o endpoint duplicado de tendência da V1 não será reimplementado.
- **P3 e P4 resolvidas** nessa direção.

**Impactos:** existe uma única implementação de cada análise; os resultados visíveis da V1 são preservados por testes de ouro; não há duas lógicas de tendência ou distribuição.

---

### D09 — Preservação da V1 — resolvida

**Contexto:** a V1 é a referência funcional e visual, mas não a arquitetura a ser preservada.

**Decisão:**
- Funcionalidades e experiência de uso existentes devem ser preservadas.
- A V1 é referência para funcionalidades, fluxos, regras já implementadas, componentes e padrões visuais.
- Alterações visuais ou funcionais só entram com ganho significativo justificado e aprovação prévia.
- Funcionalidades não mencionadas nas regras consolidadas não devem ser tratadas como descartáveis.

**Impactos:** a V2 reimplementa os fluxos e a linguagem visual, sem copiar código, migrations ou configurações da V1.

---

## 2. Decisões de arquitetura

### A01 — Next.js + NestJS — resolvida

**Contexto:** o planejamento da V2 definiu separação explícita entre frontend e backend, com modularidade, injeção de dependências e separação de responsabilidades.

**Decisão:**
- Frontend: Next.js com React e TypeScript.
- Backend: NestJS como aplicação independente.
- Banco de dados: PostgreSQL.
- ORM: Prisma.
- Arquitetura: monólito modular, sem microsserviços.
- A arquitetura fullstack com Next.js como backend não é adotada.

**Impactos:** dois deployáveis; o Next.js não acessa o banco e não contém regra de negócio; o NestJS concentra domínio, autenticação e persistência.

---

### A02 — Monorepo com pnpm workspaces — resolvida

**Contexto:** o frontend, o backend e os contratos evoluem juntos.

**Decisão:**
- Um único repositório com `apps/web`, `apps/api` e `packages/contracts`.
- pnpm workspaces.
- As aplicações continuam deployáveis de forma independente.

**Impactos:** contratos compartilhados, CI único e mudanças atômicas; builds Docker precisam considerar o contexto do workspace.

---

### A03 — Next.js como BFF — resolvida

**Contexto:** o navegador não deve acessar a API NestJS diretamente.

**Decisão:**
- O navegador fala apenas com o Next.js, na mesma origem.
- O servidor Next.js chama o NestJS por HTTP/JSON, com `Authorization: Bearer`.
- Server Components fazem leituras; Server Actions finas fazem mutações; Route Handlers fazem proxy de exportação.
- Nenhuma regra de negócio no Next.js.
- Contratos Zod compartilhados validam entrada e saída.
- Erros padronizados em `{ error: { code, message, details? } }`.
- Sem CORS no caminho normal; a API fica interna no self-host.
- Sem retry automático em mutações.

**Impactos:** o JWT não é exposto ao navegador; há um salto interno adicional; a API pode ser reutilizada por outros clientes no futuro.

---

### A04 — Autenticação — resolvida

**Contexto:** conta administrativa única, sem RBAC.

**Decisão:**
- O NestJS é o provedor de identidade.
- Login valida email/senha e emite JWT.
- O Next.js armazena o JWT em cookie `httpOnly`, `secure` em produção e `SameSite=Lax`.
- Guard global no NestJS; apenas login e health são públicos.
- `401` limpa o cookie e redireciona para o login.
- Rate limiting no login e hash de senha com argon2id ou bcrypt, conforme compatibilidade verificada na fundação.
- Sem Auth.js e sem papéis.
- `proxy.ts` protege rotas por presença de cookie; a validação real é sempre do NestJS.

**Impactos:** uma única camada de identidade; a mecânica de seed e redefinição de senha continua pendente (P8).

---

### A05 — Persistência — resolvida

**Contexto:** somente o backend deve acessar o banco.

**Decisão:**
- O Prisma e as migrations ficam em `apps/api`.
- O `PrismaService` centraliza a conexão.
- `prisma migrate dev` local; `prisma migrate deploy` no deploy.
- Migrations executadas antes do start da API.
- Transações para geração de cobranças, lançamento em lote e transições de edição.
- Timezone de negócio `America/Sao_Paulo`; timestamps em UTC.
- Sem jobs em background nesta etapa; a geração de cobranças é manual.

**Impactos:** o frontend não importa `@prisma/client`; a consistência transacional fica no backend.

---

### A06 — Contratos compartilhados — resolvida

**Contexto:** frontend e backend precisam concordar sobre entrada e saída.

**Decisão:**
- `packages/contracts` contém schemas Zod e tipos compartilhados.
- O pacote não depende de NestJS, Prisma ou Next.js.
- O backend valida as requisições; o frontend valida formulários e parseia respostas.

**Impactos:** uma única definição de contrato; evita divergência entre DTOs e formulários.

---

### A07 — Organização do backend — resolvida

**Contexto:** manter separação de responsabilidades sem excesso de camadas.

**Decisão:**
- Controllers recebem HTTP e devolvem respostas.
- Services concentram casos de uso, regras e transações.
- `PrismaService` centraliza o acesso ao Prisma.
- `domain/` contém funções e regras puras quando necessário.
- Não há repositories genéricos ou obrigatórios.
- Repository específico é usado apenas quando houver benefício concreto, como consultas complexas ou isolamento real da persistência.

**Impactos:** CRUD simples usa `PrismaService` diretamente no service; consultas complexas podem ter arquivos específicos, sem camadas cerimoniais.

---

### A08 — Exclusão de notas — resolvida

**Contexto:** ausência de registro representa ausência de entrega.

**Decisão:**
- `Grade` tem hard delete.
- A edição de notas existentes é permitida.
- A exclusão exige confirmação na interface.
- Não há soft delete de nota.
- Unicidade por aluno, edição e semana.

**Impactos:** não há auditoria de notas excluídas; a ausência de linha representa ausência de entrega; a unicidade permite relançar a nota.

---

### A09 — Desativação e geração de cobranças — resolvida (regra); P9 aberta (mecânica)

**Contexto:** `deactivatedAt` registra somente a última desativação. Reativações anteriores apagam a informação de períodos de inatividade, independentemente de o aluno estar ativo ou inativo hoje. Não há histórico de matrículas.

**Decisão — geração do mês corrente:**
- Automática, idempotente e baseada nas regras definidas.
- Elegível quando `monthlyFeeCents > 0` e `deactivatedAt` é nulo ou ocorreu dentro do mês corrente.
- Cria apenas cobranças ausentes; nunca altera as existentes.
- Saída no meio do mês gera cobrança integral.
- Reativação no mês gera cobrança integral.
- Nenhuma geração automática para meses anteriores.

**Decisão — competências passadas (backfill):**
- Sempre exige prévia, seleção explícita dos alunos e confirmação da professora.
- Nunca é automático e nunca é disparado por reativação.
- O sistema pode bloquear situações comprovadamente inválidas:
  - competência anterior ao mês de cadastro;
  - competência posterior ao mês da última desativação, quando o aluno está inativo hoje.
- Para qualquer competência cuja elegibilidade histórica não possa ser comprovada, apresenta aviso explícito e exige confirmação. Isso inclui alunos ativos hoje e alunos inativos com reativações anteriores.
- A ausência de bloqueio não significa elegibilidade comprovada.
- Cobranças existentes são ignoradas e nunca alteradas.
- A criação é idempotente.
- O valor é integral, sem proporcionalidade.

**Impactos e limitações:**
- A regra é simples e impede cobranças retroativas automáticas.
- O backfill depende da conferência da professora para competências passadas.
- Se forem necessários backfill automático, auditoria de períodos ativos ou relatórios históricos, será preciso introduzir histórico mínimo de períodos de status; isso não é antecipado nesta versão.
- A mecânica e a UX do backfill continuam pendentes (P9).

---

### A10 — Turmas independentes das edições — resolvida

**Contexto:** turmas são agrupamentos operacionais persistentes.

**Decisão:**
- Não há `editionId` em `Classroom`.
- As turmas persistem entre edições.
- O aluno pode mudar de turma.
- Notas continuam vinculadas ao aluno e à edição.
- As análises usam a composição atual da turma.

**Impactos:** **P6 resolvida**; não há reconstrução histórica da composição das turmas.

---

### A11 — Implementação canônica das análises — resolvida

**Contexto:** a V1 tinha duas lógicas de tendência e uma distribuição ambígua.

**Decisão:**
- Uma única implementação de cada análise, no NestJS.
- Funções puras para tendência, distribuição, médias e janela de risco.
- O endpoint duplicado de tendência da V1 é descartado.
- Testes de ouro com dados equivalentes aos da V1 preservam os resultados visíveis.
- As regras funcionais estão em D08.

**Impactos:** não há implementações duplicadas; os rótulos distinguem média/distribuição de notas de indicadores por aluno.

---

### A12 — Testes e CI — resolvida

**Contexto:** manter uma estratégia enxuta e consistente.

**Decisão:**
- Um único runner: Vitest.
- Testes unitários de domínio, services com `PrismaService` mockado, pipes e guards.
- Testes de integração com PostgreSQL real, migrations e constraints, usando `@nestjs/testing` e Supertest.
- Testes de contratos compartilhados.
- Testes de componentes com Testing Library.
- E2E com Playwright.
- CI no GitHub Actions com serviço PostgreSQL.
- Na fundação, validar Vitest com NestJS, decorators, metadata e `@nestjs/testing`. Se houver impedimento técnico concreto, apresentar justificativa antes de trocar a ferramenta.

**Impactos:** um único runner reduz inconsistência; se a compatibilidade falhar, a troca exige justificativa registrada.

---

## 3. Pendências

As pendências abaixo não bloqueiam a arquitetura aprovada. Cada uma deve ser decidida antes ou durante a implementação do módulo correspondente.

| ID | Pendência | Módulo | Observação |
|---|---|---|---|
| P2 | A confirmação de pagamento pode usar valor diferente da cobrança? | Financeiro | Se sim, adicionar `paidAmountCents` opcional em `Charge`, sem nova entidade. |
| P5 | Uma edição fechada pode ser reaberta? Fechar a atual e abrir a próxima é uma operação atômica? | Edições | A transação será definida no service. |
| P7 | Ao reativar um aluno, o vínculo com a turma anterior é mantido? | Alunos | A arquitetura suporta manter ou limpar o vínculo. |
| P8 | Qual a mecânica do seed e se haverá reset de senha administrativa? | Autenticação | Define a operação inicial da conta única. |
| P9 | Qual a mecânica e a UX do backfill de competências passadas? | Financeiro | A regra arquitetural está definida; o fluxo detalhado será fechado no módulo. |
| — | Qual o ambiente definitivo de hospedagem? | Infraestrutura | Docker Compose self-host ou Vercel + PostgreSQL gerenciado. |
| — | Quais as versões exatas das dependências? | Fundação | Verificar versões estáveis e compatibilidade antes de fixar. |
| — | O Vitest é compatível com NestJS, decorators, metadata e `@nestjs/testing`? | Fundação | Validar; se houver impedimento concreto, justificar antes de trocar. |

**Resolvidas:** P1 (quatro indicadores financeiros), P3 e P4 (análises canônicas) e P6 (turmas persistentes, sem `editionId`).

---

## 4. Governança

- Decisões resolvidas não devem ser reabertas sem solicitação explícita.
- Novos requisitos ou decisões não devem ser adicionados sem aprovação.
- As pendências da seção 3 devem ser resolvidas no módulo correspondente e registradas aqui ao serem decididas.
- Este documento é o registro central de decisões de negócio, escopo e arquitetura.
- Não há documentos separados por decisão (ADRs individuais).
- Detalhes técnicos de implementação ficam em [ARCHITECTURE.md](ARCHITECTURE.md).
