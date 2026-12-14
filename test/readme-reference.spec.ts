import { Controller, Get, Logger as NestLogger, type LoggerService, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Context, Effect, Layer, Logger } from 'effect';
import request from 'supertest';
import {
  EffectController,
  EffectInterceptor,
  EffectModule,
  EffectPipe,
  EffectRuntime,
  makeNestLogger,
  Retry,
  Span,
  Timeout,
} from '../src/index.js';

class Greeter extends Context.Service<Greeter, { readonly greet: () => string }>()(
  'reference/Greeter',
) {}
const GreeterLive = Layer.succeed(Greeter, { greet: () => 'hi' });

const spanName = Effect.map(Effect.currentSpan, (span) => span.name);

let attempts = 0;

@EffectController({ path: 'reference' })
@Span()
@Timeout('10 millis')
@Retry(2)
class ReferenceController {
  @Get('span')
  span() {
    return spanName;
  }

  @Get('named')
  @Span('custom.name')
  named() {
    return spanName;
  }

  @Get('slow')
  slow() {
    return Effect.as(Effect.sleep('50 millis'), 'late');
  }

  @Get('patient')
  @Timeout('1 second')
  patient() {
    return Effect.as(Effect.sleep('50 millis'), 'on time');
  }

  @Get('attempts')
  @EffectPipe((self) =>
    Effect.andThen(
      Effect.sync(() => attempts++),
      self,
    ),
  )
  @Retry(2)
  @Timeout('1 second')
  counted() {
    return Effect.flatMap(
      Effect.sync(() => attempts),
      (n) => (n < 3 ? Effect.fail('again') : Effect.succeed(n)),
    );
  }
}

@Controller('plain')
class PlainController {
  @Get()
  greet() {
    return Effect.map(Greeter, (greeter) => greeter.greet());
  }
}

const start = async (
  imports: ReadonlyArray<unknown>,
  extra: { readonly global?: boolean } = {},
) => {
  const moduleRef = await Test.createTestingModule({
    imports: imports as never,
    controllers: extra.global ? [PlainController] : [ReferenceController],
    providers: extra.global ? [{ provide: APP_INTERCEPTOR, useClass: EffectInterceptor }] : [],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  await app.init();
  return app;
};

describe('README reference claims', () => {
  it('accepts Nest controller options and names spans after the controller and method', async () => {
    const app = await start([EffectModule.forRoot({})]);
    await request(app.getHttpServer())
      .get('/reference/span')
      .expect(200, 'ReferenceController.span');
    await request(app.getHttpServer()).get('/reference/named').expect(200, 'custom.name');
    await app.close();
  });

  it('lets a method decorator replace the one on the controller', async () => {
    const app = await start([EffectModule.forRoot({})]);
    await request(app.getHttpServer()).get('/reference/slow').expect(408);
    await request(app.getHttpServer()).get('/reference/patient').expect(200, 'on time');
    await app.close();
  });

  it('runs @EffectPipe inside the retries, once per attempt', async () => {
    attempts = 0;
    const app = await start([EffectModule.forRoot({})]);
    await request(app.getHttpServer()).get('/reference/attempts').expect(200, '3');
    expect(attempts).toBe(3);
    await app.close();
  });

  it('makes every controller Effect-aware with a global EffectInterceptor', async () => {
    const app = await start([EffectModule.forRoot({ layer: GreeterLive })], { global: true });
    await request(app.getHttpServer()).get('/plain').expect(200, 'hi');
    await app.close();
  });

  it('builds the layer from injected providers with forRootAsync', async () => {
    const DATABASE_URL = Symbol('DATABASE_URL');
    @Module({ providers: [{ provide: DATABASE_URL, useValue: 'db://x' }], exports: [DATABASE_URL] })
    class ConfigModule {}

    const app = await start([
      EffectModule.forRootAsync({
        imports: [ConfigModule],
        inject: [DATABASE_URL],
        useFactory: async (url: string) => ({
          layer: Layer.succeed(Greeter, { greet: () => url }),
        }),
      }),
    ]);
    expect(app.get(EffectRuntime).service(Greeter).greet()).toBe('db://x');
    await app.close();
  });

  it('sends Effect logs to a Nest logger of your choice with makeNestLogger', async () => {
    const lines: Array<readonly [string, unknown]> = [];
    const sink: LoggerService = {
      log: (message, context) => lines.push([String(message), context]),
      error: () => undefined,
      warn: () => undefined,
    };
    NestLogger.overrideLogger(sink);

    const runtime = await EffectRuntime.create(
      Layer.mergeAll(GreeterLive, Logger.layer([makeNestLogger(new NestLogger('Billing'))])),
      { logger: false },
    );
    await runtime.runPromise(Effect.logInfo('invoice sent'));
    await runtime.dispose();
    NestLogger.overrideLogger(false);

    expect(lines).toContainEqual(['invoice sent', 'Billing']);
  });
});
