import { Effect } from '../adapters/effect.js';
import type { HandlerEffect } from '../decorators/effect-pipe.decorator.js';

type EffectGenerator = Generator<HandlerEffect, unknown, never>;

const GENERATOR_TAG = '[object Generator]';

export const isGenerator = (value: unknown): value is EffectGenerator =>
  typeof value === 'object' &&
  value !== null &&
  Object.prototype.toString.call(value) === GENERATOR_TAG;

export const toEffect = (value: unknown): HandlerEffect | undefined => {
  if (typeof value !== 'object' || value === null) return undefined;
  if (Effect.isEffect(value)) return value;
  if (isGenerator(value)) return Effect.gen(() => value);
  return undefined;
};
