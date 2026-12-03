import type { INestApplication } from "@nestjs/common";

import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";

export const API_PREFIX = "v1";

/**
 * Aplicação da configuração HTTP compartilhada entre `main.ts` e os testes
 * e2e, para que ambos exercitem o mesmo prefixo e o mesmo filtro de exceções.
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalFilters(new AllExceptionsFilter());
}
