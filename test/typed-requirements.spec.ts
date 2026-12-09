import { Get } from '@nestjs/common';
import { Context, Effect, Layer } from 'effect';
import { EffectController, HttpRequest, NestContext } from '../src/index.js';
import { createApp } from './support/create-app.js';

class Users extends Context.Service<Users, { readonly name: () => string }>()('typed/Users') {}
class Billing extends Context.Service<Billing, { readonly total: () => number }>()(
  'typed/Billing',
) {}

@EffectController<Users>('typed')
class TypedController {
  @Get('generator')
  *generator() {
    const users = yield* Users;
    const request = yield* HttpRequest;
    yield* NestContext;
    return `${users.name()} ${request.method}`;
  }

  @Get('effect')
  effect() {
    return Effect.map(Users, (users) => users.name());
  }

  @Get('async')
  async asyncEffect() {
    return Effect.map(Users, (users) => users.name());
  }

  @Get('plain')
  plain() {
    return 'plain';
  }
}

// @ts-expect-error
@EffectController<Users>('missing-generator')
class MissingInGenerator {
  *handler() {
    const billing = yield* Billing;
    return billing.total();
  }
}

// @ts-expect-error
@EffectController<Users>('missing-effect')
class MissingInEffect {
  handler() {
    return Effect.map(Billing, (billing) => billing.total());
  }
}

// @ts-expect-error
@EffectController<Users>('missing-async')
class MissingInAsync {
  async handler() {
    return Effect.map(Billing, (billing) => billing.total());
  }
}

@EffectController('unchecked')
class UncheckedWithoutRegistration {
  handler() {
    return Effect.map(Billing, (billing) => billing.total());
  }
}

describe('compile-time requirement checking', () => {
  it('keeps typed controllers working at runtime', async () => {
    const t = await createApp({
      layer: Layer.succeed(Users, { name: () => 'Ada' }),
      controllers: [TypedController],
    });

    await t.http().get('/typed/generator').expect(200, 'Ada GET');
    await t.http().get('/typed/effect').expect(200, 'Ada');
    await t.http().get('/typed/async').expect(200, 'Ada');
    await t.http().get('/typed/plain').expect(200, 'plain');
    await t.close();
  });

  it('rejects controllers whose handlers need unprovided services', () => {
    expect([
      MissingInGenerator,
      MissingInEffect,
      MissingInAsync,
      UncheckedWithoutRegistration,
    ]).toHaveLength(4);
  });
});
