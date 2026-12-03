import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppModule } from "../src/app.module";
import { configureApp } from "../src/setup-app";

describe("Health (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /v1/health responde 200 com status ok", async () => {
    const response = await request(app.getHttpServer())
      .get("/v1/health")
      .expect(200);

    expect(response.body).toEqual({ status: "ok" });
  });

  it("responde erro no envelope padrão para rota inexistente", async () => {
    const response = await request(app.getHttpServer())
      .get("/v1/rota-inexistente")
      .expect(404);

    expect(response.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: expect.any(String),
      },
    });
  });
});
