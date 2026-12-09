import { Effect } from '../adapters/effect.js';
import type { HandlerEffect } from '../decorators/effect-pipe.decorator.js';
import type { HandlerPolicy } from './handler-policy.js';

const withRerun = (first: HandlerEffect, rerun: HandlerEffect | undefined): HandlerEffect => {
  if (rerun === undefined) return first;
  let consumed = false;
  return Effect.suspend(() => {
    if (consumed) return rerun;
    consumed = true;
    return first;
  });
};

export const applyPolicy = (
  policy: HandlerPolicy,
  first: HandlerEffect,
  rerun: HandlerEffect | undefined,
): HandlerEffect => {
  let effect = policy.retry ? withRerun(first, rerun) : first;

  for (const pipe of policy.pipes) effect = pipe(effect);

  if (policy.retry) {
    effect = Effect.retry(effect, {
      times: policy.retry.times,
      schedule: policy.retry.schedule,
      while: policy.retry.while,
    });
  }

  if (policy.timeout !== undefined) effect = Effect.timeout(effect, policy.timeout);

  if (policy.span) {
    effect = Effect.withSpan(
      effect,
      policy.span.name,
      policy.span.attributes ? { attributes: policy.span.attributes } : undefined,
    );
  }

  return effect;
};

export const hasPolicy = (policy: HandlerPolicy): boolean =>
  policy.retry !== undefined ||
  policy.timeout !== undefined ||
  policy.span !== undefined ||
  policy.pipes.length > 0;
