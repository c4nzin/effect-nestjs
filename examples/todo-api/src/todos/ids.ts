import { randomUUID } from 'node:crypto';
import { Context } from 'effect';
import { EffectService } from 'effect-nestjs';

export class Ids extends Context.Service<Ids, { readonly next: () => string }>()('todo-api/Ids') {}

// A regular Nest provider that handlers get with `yield* Ids`.
@EffectService(Ids)
export class RandomIds {
  next() {
    return randomUUID();
  }
}
