import { Cause, Context, Effect, type Exit, Layer, ManagedRuntime } from '../adapters/effect.js';
import type { OnApplicationShutdown } from '../adapters/nest.js';
import { nestLoggerLayer } from '../logging/nest-logger.js';
import type { EffectLayer } from '../module/effect-module.options.js';
import { EffectServiceConflictError, EffectServiceNotFoundError } from '../bridge/bridge.errors.js';
import type { EffectServiceKey } from '../bridge/effect-service-key.js';
import { EffectRuntimeInitError } from './effect-runtime-init.error.js';

type AnyContext = Context.Context<never>;

export type DiscoveredServices = ReadonlyArray<readonly [EffectServiceKey, unknown]>;

export type ServiceDiscovery = () => DiscoveredServices;

export interface EffectRuntimeOptions {
  readonly logger?: boolean;
}

export class EffectRuntime implements OnApplicationShutdown {
  private disposed: Promise<void> | undefined;
  private discovery: ServiceDiscovery | undefined;
  private settled = false;
  private readonly discovered = new Map<string, unknown>();

  private constructor(
    private readonly managed: ManagedRuntime.ManagedRuntime<never, unknown>,
    private context: AnyContext,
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
    this.syncServices();
    return Effect.runPromise(this.provide(effect), { signal });
  }

  runPromiseExit<A, E, R>(
    effect: Effect.Effect<A, E, R>,
    signal?: AbortSignal,
  ): Promise<Exit.Exit<A, E>> {
    this.syncServices();
    return Effect.runPromiseExit(this.provide(effect), { signal });
  }

  runCallback<A, E, R>(
    effect: Effect.Effect<A, E, R>,
    onExit: (exit: Exit.Exit<A, E>) => void,
    services?: Context.Context<never>,
  ): () => void {
    this.syncServices();
    const context = services ? Context.merge(this.context, services) : this.context;
    const interrupt = Effect.runCallback(
      Effect.provideContext(effect, context as unknown as Context.Context<R>),
      { onExit },
    );
    return () => interrupt();
  }

  service<S>(key: EffectServiceKey<S>): S {
    this.syncServices();
    const found = Context.getOption(this.context as Context.Context<unknown>, key);
    if (found._tag === 'None') throw new EffectServiceNotFoundError(key.key);
    return found.value;
  }

  register<S>(key: EffectServiceKey<S>, implementation: S): void {
    if (Context.getOption(this.context as Context.Context<unknown>, key)._tag === 'Some') {
      throw new EffectServiceConflictError(key.key);
    }
    this.context = Context.add(
      this.context as Context.Context<unknown>,
      key,
      implementation,
    ) as AnyContext;
  }

  useServiceDiscovery(discovery: ServiceDiscovery): void {
    this.discovery = discovery;
  }

  syncServices(): void {
    const discovery = this.discovery;
    if (discovery === undefined) return;
    if (this.settled) this.discovery = undefined;
    const seen = new Set<string>();
    for (const [key, instance] of discovery()) {
      if (seen.has(key.key)) throw new EffectServiceConflictError(key.key);
      seen.add(key.key);
      this.adopt(key, instance);
    }
  }

  settleServices(): void {
    this.settled = true;
    this.syncServices();
  }

  private adopt(key: EffectServiceKey, instance: unknown): void {
    const previous = this.discovered.get(key.key);
    if (previous === instance) return;
    if (previous === undefined) {
      this.register(key, instance);
    } else {
      this.context = Context.add(
        this.context as Context.Context<unknown>,
        key,
        instance,
      ) as AnyContext;
    }
    this.discovered.set(key.key, instance);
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
