import { Context } from '../adapters/effect.js';

export type EffectServiceKey<S = unknown> = Context.Key<unknown, S>;

export type EffectServiceShape<K> = K extends Context.Key<unknown, infer S> ? S : never;

export const isEffectServiceKey = (value: unknown): value is EffectServiceKey =>
  Context.isKey(value);

export const effectServiceToken = (key: EffectServiceKey): symbol =>
  Symbol.for(`effect-nestjs:service:${key.key}`);
