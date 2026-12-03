import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Request, Response } from "express";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

const DEFAULT_ERROR_CODES: Readonly<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: "BAD_REQUEST",
  [HttpStatus.UNAUTHORIZED]: "UNAUTHORIZED",
  [HttpStatus.FORBIDDEN]: "FORBIDDEN",
  [HttpStatus.NOT_FOUND]: "NOT_FOUND",
  [HttpStatus.METHOD_NOT_ALLOWED]: "METHOD_NOT_ALLOWED",
  [HttpStatus.CONFLICT]: "CONFLICT",
  [HttpStatus.UNPROCESSABLE_ENTITY]: "UNPROCESSABLE_ENTITY",
  [HttpStatus.TOO_MANY_REQUESTS]: "TOO_MANY_REQUESTS",
  [HttpStatus.INTERNAL_SERVER_ERROR]: "INTERNAL_SERVER_ERROR",
};

const INTERNAL_ERROR_MESSAGE = "Erro interno do servidor.";

/**
 * Filtro global que normaliza toda resposta de erro no envelope
 * `{ error: { code, message, details? } }`.
 *
 * Erros 5xx são sempre genéricos para o cliente: mensagem, `details` e stack
 * do servidor ficam restritos ao log. Em 4xx, apenas `code`, `message` e
 * `details` são repassados, com `details` sanitizado.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const context = `${request.method} ${request.url}`;

    if (exception instanceof HttpException) {
      const status = exception.getStatus();

      if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
        this.logger.error(`${context} -> ${status}`, this.stackOf(exception));
        response.status(status).json(this.internalBody(status));
        return;
      }

      response
        .status(status)
        .json(this.toBody(status, exception.getResponse()));
      return;
    }

    this.logger.error(
      `${context} -> ${HttpStatus.INTERNAL_SERVER_ERROR}`,
      this.stackOf(exception),
    );
    response
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .json(this.internalBody(HttpStatus.INTERNAL_SERVER_ERROR));
  }

  private internalBody(status: number): ApiErrorBody {
    return {
      error: {
        code: DEFAULT_ERROR_CODES[status] ?? `HTTP_${status}`,
        message: INTERNAL_ERROR_MESSAGE,
      },
    };
  }

  private toBody(status: number, payload: string | object): ApiErrorBody {
    const defaultCode = DEFAULT_ERROR_CODES[status] ?? `HTTP_${status}`;

    if (typeof payload === "string") {
      return {
        error: {
          code: defaultCode,
          message: payload,
        },
      };
    }

    const record = payload as Record<string, unknown>;
    const rawMessage = record.message;
    const details = this.toSafeDetails(
      record.details ?? (Array.isArray(rawMessage) ? rawMessage : undefined),
    );

    return {
      error: {
        code: typeof record.code === "string" ? record.code : defaultCode,
        message: this.toMessage(rawMessage),
        ...(details === undefined ? {} : { details }),
      },
    };
  }

  private toMessage(rawMessage: unknown): string {
    if (typeof rawMessage === "string") {
      return rawMessage;
    }

    if (Array.isArray(rawMessage)) {
      return rawMessage.map(String).join("; ");
    }

    return "Erro na requisição.";
  }

  /**
   * Copia apenas dados serializáveis de `details`, descartando `Error`,
   * referências circulares e chaves que exponham rastros internos.
   */
  private toSafeDetails(
    value: unknown,
    seen: WeakSet<object> = new WeakSet(),
  ): unknown {
    if (value === undefined) {
      return undefined;
    }

    if (value === null || typeof value !== "object") {
      return value;
    }

    if (value instanceof Error || seen.has(value)) {
      return undefined;
    }

    seen.add(value);

    if (Array.isArray(value)) {
      return value.map((entry) => {
        const safe = this.toSafeDetails(entry, seen);
        return safe === undefined ? null : safe;
      });
    }

    const output: Record<string, unknown> = {};

    for (const [key, entry] of Object.entries(value)) {
      if (key === "stack" || key === "trace") {
        continue;
      }

      const safe = this.toSafeDetails(entry, seen);

      if (safe !== undefined) {
        output[key] = safe;
      }
    }

    return output;
  }

  private stackOf(exception: unknown): string | undefined {
    return exception instanceof Error ? exception.stack : String(exception);
  }
}
