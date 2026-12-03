import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  type ArgumentsHost,
} from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AllExceptionsFilter } from "./all-exceptions.filter";

interface FakeResponse {
  status: ReturnType<typeof vi.fn>;
  json: ReturnType<typeof vi.fn>;
}

describe("AllExceptionsFilter", () => {
  let response: FakeResponse;
  let host: ArgumentsHost;

  beforeEach(() => {
    response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };

    host = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => ({ method: "GET", url: "/v1/teste" }),
      }),
    } as unknown as ArgumentsHost;

    vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("mantém o envelope para erros 4xx", () => {
    new AllExceptionsFilter().catch(
      new NotFoundException("Aluno não encontrado"),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: "NOT_FOUND",
        message: "Aluno não encontrado",
      },
    });
  });

  it("remove stack e rastros internos de details em erros 4xx", () => {
    new AllExceptionsFilter().catch(
      new BadRequestException({
        message: "Dados inválidos.",
        code: "VALIDATION_ERROR",
        details: { campo: "nome", stack: "at interno", cause: "x" },
      }),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: "VALIDATION_ERROR",
        message: "Dados inválidos.",
        details: { campo: "nome", cause: "x" },
      },
    });
  });

  it("não expõe mensagem nem details de erros 5xx", () => {
    new AllExceptionsFilter().catch(
      new InternalServerErrorException({
        message: "falha no banco: senha=segredo",
        code: "DB_ERROR",
        details: { stack: "at segredo", host: "db-interno" },
      }),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Erro interno do servidor.",
      },
    });
    expect(JSON.stringify(response.json.mock.calls)).not.toContain("segredo");
  });

  it("normaliza exceções não HTTP sem vazar stack", () => {
    new AllExceptionsFilter().catch(
      new Error("falha interna secreta"),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Erro interno do servidor.",
      },
    });
    expect(JSON.stringify(response.json.mock.calls)).not.toContain("secreta");
  });
});
