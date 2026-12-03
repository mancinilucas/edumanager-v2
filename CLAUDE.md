@AGENTS.md

# CLAUDE.md

Instruções específicas para o Claude Code neste repositório. As regras gerais estão em `AGENTS.md` (importado acima); a documentação oficial (`README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`) prevalece sobre ambos.

## Antes de agir

- Consulte `docs/DECISIONS.md` e `docs/ARCHITECTURE.md` **antes de qualquer decisão arquitetural**, de schema, de contrato ou de implementação de módulo.
- Analise o código e a estrutura existentes antes de modificá-los. Não assuma que algo ainda não existe: verifique.
- Verifique se a mudança está coberta por uma decisão registrada (D01–D09, A01–A12) ou se é uma pendência (P2, P5, P7, P8, P9).
- Se houver conflito entre documentos, ambiguidade ou lacuna, pare e sinalize. Não escolha silenciosamente.

## Alterações estruturais

- Apresente um plano antes de mudanças estruturais relevantes — schema/migrations, novas entidades, módulos, pacotes, dependências, contratos, autenticação, convenção de pastas ou regra de negócio — e aguarde aprovação explícita.
- **Não altere decisões aprovadas sem autorização explícita.** Isso inclui a separação Next.js/NestJS, o BFF, o acesso exclusivo ao banco pelo NestJS, os contratos Zod, a autenticação JWT, o modelo de dados, o financeiro e as análises canônicas.
- Não registre novas decisões em `docs/DECISIONS.md` por conta própria.
- O projeto já tem documentação e arquitetura aprovadas, monorepo pnpm configurado e as aplicações `apps/web` (Next.js) e `apps/api` (NestJS) inicializadas. Prisma, PostgreSQL, migrations, autenticação e módulos de negócio ainda não estão implementados: não os implemente sem solicitação explícita e aprovação prévia.

## Commits

- **Nunca se incluir como co-autor dos commits.** Não adicione trailer `Co-Authored-By: Claude`, nem equivalente, em nenhuma mensagem de commit.
- **Não inclua informações de autoria na mensagem de commit** (nome, e-mail ou `@usuario`). A conta do GitHub já fica associada automaticamente ao commit e ao PR.
- Use `git log` para conferir o padrão local de mensagens de commit antes de commitar.

## Testes

- Execute os testes pertinentes à mudança (`pnpm test`, `pnpm test:e2e`, ou o comando do workspace) quando o código existir.
- Apresente os resultados de forma honesta: comando executado, resultado, falhas e o que não pôde ser testado. Nunca declare algo concluído sem tê-lo verificado.
