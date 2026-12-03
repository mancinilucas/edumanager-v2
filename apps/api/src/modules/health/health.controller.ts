import { Controller, Get } from "@nestjs/common";

export interface HealthResponse {
  status: "ok";
}

/**
 * Liveness da API. Nesta etapa não depende de banco de dados.
 */
@Controller("health")
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: "ok" };
  }
}
