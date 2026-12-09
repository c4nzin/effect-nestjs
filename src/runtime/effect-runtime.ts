import { Cause, Context, Effect, type Exit, Layer, ManagedRuntime } from '../adapters/effect.js';
import type { OnApplicationShutdown } from '../adapters/nest.js';
import { nestLoggerLayer } from '../logging/nest-logger.js';
import type { EffectLayer } from '../module/effect-module.options.js';
import { EffectRuntimeInitError } from './effect-runtime-init.error.js';

type AnyContext = Context.Context<never>;

export interface EffectRuntimeOptions {
  readonly logger?: boolean;
}

export class EffectRuntime implements OnApplicationShutdown {
  private disposed: Promise<void> | undefined;

  private constructor(
    private readonly managed: ManagedRuntime.ManagedRuntime<never, unknown>,
    private readonly context: AnyContext,
  ) {}

  static async create(
    layer: EffectLayer = Layer.empty,
    options: EffectRuntimeOptions = {},
  ): Promise<EffectRuntime> {
    const withLogger =
      options.logger === false ? layer : Layer.provideMerge(layer, nestLoggerLayer());
    const managed = ManagedRuntime.make(withLogger);
    const exit = await Effect.runPromiseExit(managed.contextEffect);
    if (exit._tag === 'Failure') {
      await managed.dispose();
      throw new EffectRuntimeInitError(Cause.pretty(exit.cause), {
        cause: Cause.squash(exit.cause),
      });
    }
    return new EffectRuntime(managed, exit.value);
  }

  runPromise<A, E, R>(effect: Effect.Effect<A, E, R>, signal?: AbortSignal): Promise<A> {
    return Effect.runPromise(this.provide(effect), { signal });
  }

  runPromiseExit<A, E, R>(
    effect: Effect.Effect<A, E, R>,
    signal?: AbortSignal,
  ): Promise<Exit.Exit<A, E>> {
    return Effect.runPromiseExit(this.provide(effect), { signal });
  }

  runCallback<A, E, R>(
    effect: Effect.Effect<A, E, R>,
    onExit: (exit: Exit.Exit<A, E>) => void,
    services?: Context.Context<never>,
  ): () => void {
    const context = services ? Context.merge(this.context, services) : this.context;
    const interrupt = Effect.runCallback(
      Effect.provideContext(effect, context as unknown as Context.Context<R>),
      { onExit },
    );
    return () => interrupt();
  }

  dispose(): Promise<void> {
    this.disposed ??= this.managed.dispose();
    return this.disposed;
  }

  onApplicationShutdown(): Promise<void> {
    return this.dispose();
  }

  private provide<A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E> {
    return Effect.provideContext(effect, this.context as unknown as Context.Context<R>);
  }
}
