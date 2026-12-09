import { Get, Global, Inject, Injectable, Module, Scope } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Context, Effect, Layer } from 'effect';
import request from 'supertest';
import {
  EffectController,
  EffectModule,
  EffectRuntime,
  EffectService,
  EffectServiceConflictError,
  EffectServiceNotFoundError,
  InjectEffect,
  InvalidEffectFeatureError,
  RequestScopedEffectServiceError,
} from '../src/index.js';

class Clock extends Context.Service<Clock, { readonly now: () => number }>()('test/Clock') {}

class Users extends Context.Service<
  Users,
  {
    readonly find: (
      id: string,
    ) => Effect.Effect<
      { readonly id: string; readonly name: string; readonly seenAt: number },
      never,
      Clock
    >;
  }
>()('test/Users') {}

const ClockLive = Layer.succeed(Clock, { now: () => 1_700_000_000_000 });

@Injectable()
class UserStore {
  readonly names: Readonly<Record<string, string>> = { u1: 'Ada' };
}

@EffectService(Users)
class NestUsers {
  constructor(@Inject(UserStore) private readonly store: UserStore) {}

  find(id: string) {
    const store = this.store;
    return Effect.gen(function* () {
      const clock = yield* Clock;
      return { id, name: store.names[id] ?? 'unknown', seenAt: clock.now() };
    });
  }
}

@Injectable()
class Reports {
  constructor(
    @InjectEffect(Clock) readonly clock: Clock['Service'],
    @Inject(NestUsers) readonly users: NestUsers,
  ) {}
}

@EffectController('users')
class UsersController {
  @Get(':id')
  *find() {
    const users = yield* Users;
    return yield* users.find('u1');
  }
}

@Module({
  imports: [EffectModule.forFeature([Clock])],
  providers: [UserStore, NestUsers, Reports],
  controllers: [UsersController],
  exports: [Reports],
})
class UsersModule {}

const compile = (imports: NonNullable<Parameters<typeof Test.createTestingModule>[0]['imports']>) =>
  Test.createTestingModule({ imports }).compile();

describe('Nest <-> Effect DI bridge', () => {
  it('registers @EffectService providers, with their Nest dependencies, as Effect services', async () => {
    const moduleRef = await compile([EffectModule.forRoot({ layer: ClockLive }), UsersModule]);
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();

    await request(app.getHttpServer())
      .get('/users/u1')
      .expect(200, { id: 'u1', name: 'Ada', seenAt: 1_700_000_000_000 });
    await app.close();
  });

  it('injects layer services into Nest providers with @InjectEffect', async () => {
    const app = await compile([EffectModule.forRoot({ layer: ClockLive }), UsersModule]);
    await app.init();

    expect(app.get(Reports).clock.now()).toBe(1_700_000_000_000);
    await app.close();
  });

  it('uses the same instance for Nest injection and Effect resolution', async () => {
    const app = await compile([EffectModule.forRoot({ layer: ClockLive }), UsersModule]);
    await app.init();

    const fromEffect = await app.get(EffectRuntime).runPromise(Users);
    expect(fromEffect).toBe(app.get(Reports).users);
    await app.close();
  });

  it('fails startup when @InjectEffect asks for a service the layer does not provide', async () => {
    await expect(compile([EffectModule.forRoot({}), UsersModule])).rejects.toBeInstanceOf(
      EffectServiceNotFoundError,
    );
  });

  it('fails startup when a service is provided both by the layer and an @EffectService', async () => {
    const UsersLayer = Layer.succeed(Users, { find: () => Effect.die('unused') });
    const startup = async () => {
      const app = await compile([
        EffectModule.forRoot({ layer: Layer.merge(ClockLive, UsersLayer) }),
        UsersModule,
      ]);
      await app.init();
    };

    await expect(startup()).rejects.toBeInstanceOf(EffectServiceConflictError);
  });

  it('rejects anything that is not a service key in forFeature', () => {
    expect(() => EffectModule.forFeature([UserStore as never])).toThrow(InvalidEffectFeatureError);
  });

  it('refuses request-scoped @EffectService providers', async () => {
    @Injectable({ scope: Scope.REQUEST })
    class PerRequest {
      constructor(@Inject(REQUEST) readonly req: unknown) {}
    }

    @EffectService(Clock)
    class ScopedClock {
      constructor(@Inject(PerRequest) readonly perRequest: PerRequest) {}
      now() {
        return 0;
      }
    }

    @Module({ providers: [PerRequest, ScopedClock] })
    class ScopedModule {}

    const app = await compile([EffectModule.forRoot({}), ScopedModule]);
    await expect(app.init()).rejects.toBeInstanceOf(RequestScopedEffectServiceError);
  });

  it('lets any onModuleInit hook use @EffectService services, whatever the module order', async () => {
    const seen: string[] = [];

    @Injectable()
    class EarlyConsumer {
      constructor(@Inject(EffectRuntime) private readonly runtime: EffectRuntime) {}

      async onModuleInit() {
        const user = await this.runtime.runPromise(
          Effect.flatMap(Users, (users) => users.find('u1')).pipe(Effect.provide(ClockLive)),
        );
        seen.push(user.name);
      }
    }

    @Global()
    @Module({ providers: [EarlyConsumer] })
    class EarlyGlobalModule {}

    @Module({ providers: [UserStore, NestUsers] })
    class ServicesModule {}

    const app = await compile([EarlyGlobalModule, ServicesModule, EffectModule.forRoot({})]);
    await app.init();

    expect(seen).toEqual(['Ada']);
    await app.close();
  });

  it('fails startup when the same @EffectService class is listed in two modules', async () => {
    @Module({ providers: [UserStore, NestUsers] })
    class FirstModule {}

    @Module({ providers: [UserStore, NestUsers] })
    class SecondModule {}

    const app = await compile([EffectModule.forRoot({}), FirstModule, SecondModule]);

    await expect(app.init()).rejects.toBeInstanceOf(EffectServiceConflictError);
  });

  it('runs effects from a constructor that injects the @EffectService it uses', async () => {
    @Injectable()
    class ConstructorConsumer {
      readonly user: Promise<string>;

      constructor(
        @Inject(EffectRuntime) runtime: EffectRuntime,
        @Inject(NestUsers) _users: NestUsers,
      ) {
        this.user = runtime.runPromise(
          Effect.flatMap(Users, (users) => users.find('u1')).pipe(
            Effect.map((user) => user.name),
            Effect.provide(ClockLive),
          ),
        );
      }
    }

    @Module({ providers: [UserStore, NestUsers, ConstructorConsumer] })
    class ConstructorModule {}

    const app = await compile([EffectModule.forRoot({}), ConstructorModule]);
    await app.init();

    await expect(app.get(ConstructorConsumer).user).resolves.toBe('Ada');
    await app.close();
  });

  it('replaces a service captured before it was constructed with the real instance', async () => {
    class Greeting extends Context.Service<Greeting, { readonly text: () => string }>()(
      'test/Greeting',
    ) {}

    const SLOW_DEPENDENCY = Symbol('SLOW_DEPENDENCY');
    const slowDependency = {
      provide: SLOW_DEPENDENCY,
      useFactory: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return { value: 'hello' };
      },
    };

    @EffectService(Greeting)
    class NestGreeting {
      private readonly value: string;
      constructor(@Inject(SLOW_DEPENDENCY) dependency: { readonly value: string }) {
        this.value = dependency.value;
      }
      text() {
        return this.value;
      }
    }

    @Injectable()
    class EagerCaller {
      constructor(@Inject(EffectRuntime) runtime: EffectRuntime) {
        void runtime.runPromise(Effect.void);
      }
    }

    @Module({ providers: [EagerCaller, slowDependency, NestGreeting] })
    class EagerModule {}

    const app = await compile([EffectModule.forRoot({}), EagerModule]);
    await app.init();

    const text = await app
      .get(EffectRuntime)
      .runPromise(Effect.map(Greeting, (greeting) => greeting.text()));
    expect(text).toBe('hello');
    await app.close();
  });

  it('checks at compile time that an @EffectService implements the service shape', () => {
    // @ts-expect-error
    @EffectService(Clock)
    class BrokenClock {
      later() {
        return 1;
      }
    }
    expect(BrokenClock).toBeDefined();
  });
});
