import { Inject, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Context, Data, Effect, Layer } from 'effect';
import { EffectModule, EffectRuntime, EffectRuntimeInitError } from '../src/index.js';

class Greeter extends Context.Service<Greeter, { readonly greet: (name: string) => string }>()(
  'test/Greeter',
) {}

const GreeterLive = Layer.succeed(Greeter, { greet: (name) => `Hello, ${name}` });

const greet = (name: string) =>
  Effect.gen(function* () {
    const greeter = yield* Greeter;
    return greeter.greet(name);
  });

class ConnectionRefused extends Data.TaggedError('ConnectionRefused')<{ readonly host: string }> {}

const compile = (imports: NonNullable<Parameters<typeof Test.createTestingModule>[0]['imports']>) =>
  Test.createTestingModule({ imports }).compile();

describe('EffectModule.forRoot', () => {
  it('provides an EffectRuntime that runs effects against the given layer', async () => {
    const app = await compile([EffectModule.forRoot({ layer: GreeterLive })]);

    await expect(app.get(EffectRuntime).runPromise(greet('Ada'))).resolves.toBe('Hello, Ada');
    await app.close();
  });

  it('works without a layer', async () => {
    const app = await compile([EffectModule.forRoot({})]);

    await expect(app.get(EffectRuntime).runPromise(Effect.succeed(1))).resolves.toBe(1);
    await app.close();
  });

  it('is global by default so feature modules can inject the runtime without importing it', async () => {
    @Injectable()
    class FeatureService {
      constructor(@Inject(EffectRuntime) readonly runtime: EffectRuntime) {}
    }

    @Module({ providers: [FeatureService] })
    class FeatureModule {}

    const app = await compile([EffectModule.forRoot({ layer: GreeterLive }), FeatureModule]);

    await expect(app.get(FeatureService).runtime.runPromise(greet('Grace'))).resolves.toBe(
      'Hello, Grace',
    );
    await app.close();
  });

  it('can be registered as a non-global module', async () => {
    @Injectable()
    class FeatureService {
      constructor(@Inject(EffectRuntime) readonly runtime: EffectRuntime) {}
    }

    @Module({ providers: [FeatureService] })
    class FeatureModule {}

    await expect(
      compile([EffectModule.forRoot({ layer: GreeterLive, isGlobal: false }), FeatureModule]),
    ).rejects.toThrow(/can't resolve dependencies of the FeatureService/i);
  });

  it('fails application startup with a readable error when the layer cannot be built', async () => {
    const Broken = Layer.effect(Greeter, Effect.fail(new ConnectionRefused({ host: 'db:5432' })));

    const startup = compile([EffectModule.forRoot({ layer: Broken })]);

    await expect(startup).rejects.toBeInstanceOf(EffectRuntimeInitError);
    await expect(startup).rejects.toThrow(/ConnectionRefused/);
  });

  it('releases scoped resources when the application closes', async () => {
    const events: string[] = [];
    const Scoped = Layer.effect(
      Greeter,
      Effect.acquireRelease(
        Effect.sync(() => (events.push('acquire'), { greet: (name: string) => name })),
        () => Effect.sync(() => events.push('release')),
      ),
    );

    const app = await compile([EffectModule.forRoot({ layer: Scoped })]);
    expect(events).toEqual(['acquire']);

    await app.close();
    expect(events).toEqual(['acquire', 'release']);
  });

  it('rejects an incomplete layer at compile time', () => {
    class Database extends Context.Service<Database, { readonly url: string }>()('test/Database') {}
    const NeedsDatabase = Layer.effect(
      Greeter,
      Effect.gen(function* () {
        const db = yield* Database;
        return { greet: () => db.url };
      }),
    );

    // @ts-expect-error
    EffectModule.forRoot({ layer: NeedsDatabase });
  });
});

describe('EffectModule.forRootAsync', () => {
  const GREETING = Symbol('GREETING');

  @Module({ providers: [{ provide: GREETING, useValue: 'Merhaba' }], exports: [GREETING] })
  class SettingsModule {}

  it('builds the layer from injected providers with useFactory', async () => {
    const app = await compile([
      EffectModule.forRootAsync({
        imports: [SettingsModule],
        inject: [GREETING],
        useFactory: (greeting: string) => ({
          layer: Layer.succeed(Greeter, { greet: (name) => `${greeting}, ${name}` }),
        }),
      }),
    ]);

    await expect(app.get(EffectRuntime).runPromise(greet('Linus'))).resolves.toBe('Merhaba, Linus');
    await app.close();
  });

  it('supports async factories', async () => {
    const app = await compile([
      EffectModule.forRootAsync({
        useFactory: async () => ({ layer: GreeterLive }),
      }),
    ]);

    await expect(app.get(EffectRuntime).runPromise(greet('Alan'))).resolves.toBe('Hello, Alan');
    await app.close();
  });

  it('supports useClass options factories', async () => {
    @Injectable()
    class EffectOptions {
      create() {
        return { layer: GreeterLive };
      }
    }

    const app = await compile([EffectModule.forRootAsync({ useClass: EffectOptions })]);

    await expect(app.get(EffectRuntime).runPromise(greet('Barbara'))).resolves.toBe(
      'Hello, Barbara',
    );
    await app.close();
  });
});
