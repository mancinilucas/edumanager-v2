import "reflect-metadata";

import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app.module";
import { configureApp } from "./setup-app";

const DEFAULT_PORT = 3001;

function resolvePort(value: string | undefined): number {
  if (value === undefined || value === "") {
    return DEFAULT_PORT;
  }

  const port = Number(value);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT inválida: "${value}".`);
  }

  return port;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const port = resolvePort(process.env.PORT);
  await app.listen(port);

  Logger.log(`API disponível em http://localhost:${port}/v1`, "Bootstrap");
}

bootstrap().catch((error: unknown) => {
  Logger.error(
    "Falha ao inicializar a API.",
    error instanceof Error ? error.stack : String(error),
    "Bootstrap",
  );
  process.exitCode = 1;
});
