import "reflect-metadata";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";

describe("GET / (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 200 JSON {"message":"Hello World"}', async () => {
    const response = await request(app.getHttpServer()).get("/").expect(200);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.body).toEqual({ message: "Hello World" });
  });
});
