import type { Effect } from '../adapters/effect.js';
import { PIPES, prependMetadata } from '../metadata/metadata.js';

export type HandlerEffect = Effect.Effect<unknown, unknown, unknown>;

export type EffectPipeFn<A = unknown, E = unknown, R = unknown> = (
  self: Effect.Effect<A, E, R>,
) => Effect.Effect<unknown, unknown, unknown>;

export function EffectPipe<A = unknown, E = unknown, R = unknown>(
  fn: EffectPipeFn<A, E, R>,
): MethodDecorator & ClassDecorator {
  if (typeof fn !== 'function') {
    throw new TypeError('effect-nestjs: @EffectPipe expects a function (self) => Effect');
  }
  return prependMetadata(PIPES, fn as EffectPipeFn);
}
