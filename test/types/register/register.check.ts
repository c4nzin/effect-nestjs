import { Get } from '@nestjs/common';
import { Context, Effect, type Layer } from 'effect';
import { EffectController } from '../../../src/index.js';

class Users extends Context.Service<Users, { readonly name: () => string }>()('register/Users') {}
class Billing extends Context.Service<Billing, { readonly total: () => number }>()(
  'register/Billing',
) {}

declare const AppLive: Layer.Layer<Users>;

declare module '../../../src/index.js' {
  interface Register {
    readonly services: Layer.Success<typeof AppLive>;
  }
}

@EffectController('users')
export class RegisteredOk {
  @Get()
  *find() {
    const users = yield* Users;
    return users.name();
  }
}

// @ts-expect-error
@EffectController('billing')
export class RegisteredMissing {
  @Get()
  total() {
    return Effect.map(Billing, (billing) => billing.total());
  }
}

@EffectController<Users | Billing>('override')
export class ExplicitOverride {
  @Get()
  total() {
    return Effect.map(Billing, (billing) => billing.total());
  }
}
