import { Cause, type Duration } from '../adapters/effect.js';
import { RequestTimeoutException } from '../adapters/nest.js';
import type { EffectPipeFn } from '../decorators/effect-pipe.decorator.js';
import type { RetryPolicy } from '../decorators/retry.decorator.js';
import type { SpanOptions } from '../decorators/span.decorator.js';
import { type ErrorMapping, mapError } from '../errors/error-mapping.js';
import { ERROR_MAPPINGS, PIPES, readMetadata, RETRY, SPAN, TIMEOUT } from '../metadata/metadata.js';

export interface ResolvedSpan {
  readonly name: string;
  readonly attributes: Readonly<Record<string, unknown>> | undefined;
}

export interface HandlerPolicy {
  readonly mappings: ReadonlyArray<ErrorMapping>;
  readonly pipes: ReadonlyArray<EffectPipeFn>;
  readonly retry: RetryPolicy | undefined;
  readonly timeout: Duration.Input | undefined;
  readonly span: ResolvedSpan | undefined;
}

type Owner = object & { readonly name?: string };

const DEFAULT_MAPPINGS: ReadonlyArray<ErrorMapping> = [
  mapError(Cause.TimeoutError, RequestTimeoutException),
];

const list = <T>(key: symbol, owner: Owner): ReadonlyArray<T> =>
  readMetadata<ReadonlyArray<T>>(key, owner) ?? [];

const pick = <T>(key: symbol, handler: Owner, controller: Owner): T | undefined =>
  readMetadata<T>(key, handler) ?? readMetadata<T>(key, controller);

const resolveSpan = (handler: Owner, controller: Owner): ResolvedSpan | undefined => {
  const options = pick<SpanOptions>(SPAN, handler, controller);
  if (!options) return undefined;
  return {
    name: options.name ?? `${controller.name ?? 'Controller'}.${handler.name ?? 'handler'}`,
    attributes: options.attributes,
  };
};

export const resolvePolicy = (
  controller: Owner,
  handler: Owner,
  globalMappings: ReadonlyArray<ErrorMapping>,
): HandlerPolicy => ({
  mappings: [
    ...list<ErrorMapping>(ERROR_MAPPINGS, handler),
    ...list<ErrorMapping>(ERROR_MAPPINGS, controller),
    ...globalMappings,
    ...DEFAULT_MAPPINGS,
  ],
  pipes: [...list<EffectPipeFn>(PIPES, handler), ...list<EffectPipeFn>(PIPES, controller)],
  retry: pick<RetryPolicy>(RETRY, handler, controller),
  timeout: pick<Duration.Input>(TIMEOUT, handler, controller),
  span: resolveSpan(handler, controller),
});

export class PolicyCache {
  private readonly cache = new WeakMap<Owner, HandlerPolicy>();

  constructor(private readonly globalMappings: ReadonlyArray<ErrorMapping>) {}

  get(controller: Owner, handler: Owner): HandlerPolicy {
    const cached = this.cache.get(handler);
    if (cached) return cached;
    const policy = resolvePolicy(controller, handler, this.globalMappings);
    this.cache.set(handler, policy);
    return policy;
  }
}
