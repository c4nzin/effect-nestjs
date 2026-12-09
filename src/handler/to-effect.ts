import { Effect } from '../adapters/effect.js';

type UnknownEffect = Effect.Effect<unknown, unknown, unknown>;
type EffectGenerator = Generator<UnknownEffect, unknown, never>;

const GENERATOR_TAG = '[object Generator]';

const isGenerator = (value: object): value is EffectGenerator =>
  Object.prototype.toString.call(value) === GENERATOR_TAG;

export const toEffect = (value: unknown): UnknownEffect | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  if (Effect.isEffect(value)) return value;
  if (isGenerator(value)) return Effect.gen(() => value);
  return undefined;
};
