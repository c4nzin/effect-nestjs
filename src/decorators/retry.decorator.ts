import { type Duration, Schedule } from '../adapters/effect.js';
import { type ErrorMatcher, matchesAny } from '../errors/error-matcher.js';
import { RETRY, setMetadata } from '../metadata/metadata.js';

export type RetrySchedule = Schedule.Schedule<unknown, unknown>;

export interface RetryOptions {
  readonly times?: number;
  readonly delay?: Duration.Input;
  readonly backoff?: 'fixed' | 'exponential';
  readonly on?: ReadonlyArray<ErrorMatcher>;
  readonly while?: (error: unknown) => boolean;
  readonly schedule?: RetrySchedule;
}

export interface RetryPolicy {
  readonly times: number | undefined;
  readonly schedule: RetrySchedule | undefined;
  readonly while: ((error: unknown) => boolean) | undefined;
}

const assertTimes = (times: number | undefined): void => {
  if (times !== undefined && (!Number.isInteger(times) || times < 0)) {
    throw new RangeError(
      `effect-nestjs: @Retry times must be a non-negative integer, got ${times}`,
    );
  }
};

const scheduleFrom = (options: RetryOptions): RetrySchedule | undefined => {
  if (options.schedule) return options.schedule;
  if (options.delay === undefined) return undefined;
  return options.backoff === 'exponential'
    ? Schedule.exponential(options.delay)
    : Schedule.spaced(options.delay);
};

const predicateFrom = (options: RetryOptions): RetryPolicy['while'] => {
  const { on, while: predicate } = options;
  if (on && predicate) return (error) => matchesAny(on, error) && predicate(error);
  if (on) return (error) => matchesAny(on, error);
  return predicate;
};

export const toRetryPolicy = (options: number | RetryOptions): RetryPolicy => {
  const normalized = typeof options === 'number' ? { times: options } : options;
  assertTimes(normalized.times);
  if (normalized.times === undefined && normalized.schedule === undefined) {
    throw new TypeError('effect-nestjs: @Retry needs `times`, a `schedule`, or both');
  }
  return {
    times: normalized.times,
    schedule: scheduleFrom(normalized),
    while: predicateFrom(normalized),
  };
};

export function Retry(options: number | RetryOptions): MethodDecorator & ClassDecorator {
  return setMetadata(RETRY, toRetryPolicy(options));
}
