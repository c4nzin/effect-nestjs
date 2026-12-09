import { Cause } from '../adapters/effect.js';

export const toThrowable = (cause: Cause.Cause<unknown>): unknown => {
  const failure = Cause.findErrorOption(cause);
  if (failure._tag === 'Some') return failure.value;
  return Cause.squash(cause);
};
