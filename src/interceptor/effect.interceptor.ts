import { Effect, Exit } from '../adapters/effect.js';
import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  lastValueFrom,
  mergeMap,
  type NestInterceptor,
  Observable,
  of,
} from '../adapters/nest.js';
import type { HandlerEffect } from '../decorators/effect-pipe.decorator.js';
import { findMapping } from '../errors/error-mapping.js';
import { isGenerator, toEffect } from '../handler/to-effect.js';
import { EFFECT_MODULE_OPTIONS } from '../module/effect-module.definition.js';
import type { EffectModuleOptions } from '../module/effect-module.options.js';
import { applyPolicy, hasPolicy } from '../policy/apply-policy.js';
import { type HandlerPolicy, PolicyCache } from '../policy/handler-policy.js';
import { EffectRuntime } from '../runtime/effect-runtime.js';
import { toThrowable } from '../runtime/to-throwable.js';

@Injectable()
export class EffectInterceptor implements NestInterceptor {
  private readonly policies: PolicyCache;

  constructor(
    @Inject(EffectRuntime) private readonly runtime: EffectRuntime,
    @Inject(EFFECT_MODULE_OPTIONS) options: EffectModuleOptions,
  ) {
    this.policies = new PolicyCache(options.errors ?? []);
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      mergeMap((result: unknown) => {
        const effect = toEffect(result);
        if (effect === undefined) return of(result);
        const policy = this.policies.get(context.getClass(), context.getHandler());
        return this.run(this.prepare(policy, effect, result, next), policy);
      }),
    );
  }

  private prepare(
    policy: HandlerPolicy,
    effect: HandlerEffect,
    result: unknown,
    next: CallHandler,
  ): HandlerEffect {
    if (!hasPolicy(policy)) return effect;
    const rerun = isGenerator(result) ? this.rerun(next) : undefined;
    return applyPolicy(policy, effect, rerun);
  }

  private rerun(next: CallHandler): HandlerEffect {
    return Effect.flatMap(
      Effect.promise(() => lastValueFrom(next.handle())),
      (value) => toEffect(value) ?? Effect.succeed(value),
    );
  }

  private run(effect: HandlerEffect, policy: HandlerPolicy): Observable<unknown> {
    return new Observable((subscriber) => {
      const controller = new AbortController();
      let settled = false;

      this.runtime.runPromiseExit(effect, controller.signal).then(
        (exit) => {
          settled = true;
          if (Exit.isSuccess(exit)) {
            subscriber.next(exit.value);
            subscriber.complete();
          } else if (!controller.signal.aborted) {
            const error = toThrowable(exit.cause);
            const mapping = findMapping(policy.mappings, error);
            subscriber.error(mapping ? mapping.toHttp(error) : error);
          }
        },
        (error: unknown) => {
          settled = true;
          subscriber.error(error);
        },
      );

      return () => {
        if (!settled) controller.abort();
      };
    });
  }
}
