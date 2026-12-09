import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { EffectModule, type EffectLayer, type ErrorMapping } from '../../src/index.js';

export interface TestApp {
  readonly app: INestApplication;
  readonly http: () => ReturnType<typeof request>;
  readonly close: () => Promise<void>;
}

export const createApp = async (options: {
  readonly layer?: EffectLayer;
  readonly errors?: ReadonlyArray<ErrorMapping>;
  readonly controllers?: ReadonlyArray<Type>;
  readonly imports?: ReadonlyArray<Type>;
}): Promise<TestApp> => {
  const moduleRef = await Test.createTestingModule({
    imports: [
      EffectModule.forRoot({
        ...(options.layer ? { layer: options.layer } : {}),
        ...(options.errors ? { errors: options.errors } : {}),
      }),
      ...(options.imports ?? []),
    ],
    controllers: [...(options.controllers ?? [])],
  }).compile();

  const app = moduleRef.createNestApplication<INestApplication>({ logger: false });
  await app.init();

  return {
    app,
    http: () => request(app.getHttpServer()),
    close: () => app.close(),
  };
};
