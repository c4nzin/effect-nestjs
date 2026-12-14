import type { Layer } from 'effect';
import type { Ids } from './todos/ids.js';
import { TodosInMemory } from './todos/todos.js';

export const AppLive = TodosInMemory;

// Turns on the compile-time check: a handler that uses a service missing from
// this list does not compile. `Ids` comes from an @EffectService class, not
// from the layer, so it is added by hand.
declare module 'effect-nestjs' {
  interface Register {
    services: Layer.Success<typeof AppLive> | Ids;
  }
}
