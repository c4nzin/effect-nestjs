import { Get, Inject, Injectable, Module, Scope } from '@nestjs/common';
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
    const app = await compile([
      EffectModule.forRoot({ layer: Layer.merge(ClockLive, UsersLayer) }),
      UsersModule,
    ]);

    await expect(app.init()).rejects.toBeInstanceOf(EffectServiceConflictError);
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
