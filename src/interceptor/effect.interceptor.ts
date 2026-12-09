import { type Effect, Exit } from '../adapters/effect.js';
import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  mergeMap,
  type NestInterceptor,
  Observable,
  of,
} from '../adapters/nest.js';
import { toEffect } from '../handler/to-effect.js';
import { EffectRuntime } from '../runtime/effect-runtime.js';
import { toThrowable } from '../runtime/to-throwable.js';

@Injectable()
export class EffectInterceptor implements NestInterceptor {
  constructor(@Inject(EffectRuntime) private readonly runtime: EffectRuntime) {}

  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      mergeMap((result: unknown) => {
        const effect = toEffect(result);
        return effect === undefined ? of(result) : this.run(effect);
      }),
    );
  }

  private run(effect: Effect.Effect<unknown, unknown, unknown>): Observable<unknown> {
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
            subscriber.error(toThrowable(exit.cause));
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
