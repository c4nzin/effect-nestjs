import type { Effect } from '../adapters/effect.js';
import type { HttpRequest } from '../request/http-request.js';
import type { NestContext } from '../request/nest-context.js';

export interface Register {}

export type BuiltInServices = HttpRequest | NestContext;

export type RegisteredServices = Register extends { readonly services: infer S } ? S : never;

export type IsRegistered = Register extends { readonly services: unknown } ? true : false;

type UnknownEffect<R> = Effect.Effect<unknown, unknown, R>;

type RequirementsOfResult<T> =
  T extends UnknownEffect<infer R>
    ? R
    : T extends PromiseLike<infer P>
      ? RequirementsOfResult<P>
      : T extends Generator<infer Y, unknown, unknown>
        ? Y extends UnknownEffect<infer R>
          ? R
          : never
        : never;

export type RequirementsOf<Handler> = Handler extends (...args: never[]) => infer Result
  ? RequirementsOfResult<Result>
  : never;

export interface MissingEffectServices<Handler extends PropertyKey, Missing> {
  readonly 'effect-nestjs: this handler needs Effect services that are not provided': Handler;
  readonly missing: Missing;
}

type MissingOf<Handler, Provided> = Exclude<RequirementsOf<Handler>, Provided | BuiltInServices>;

export type CheckedController<Instance, Provided> = {
  readonly [K in keyof Instance]: [MissingOf<Instance[K], Provided>] extends [never]
    ? Instance[K]
    : MissingEffectServices<K, MissingOf<Instance[K], Provided>>;
};

export type ControllerClass = abstract new (...args: never[]) => object;

export type ProvidedFor<Explicit> = [Explicit] extends [never]
  ? IsRegistered extends true
    ? RegisteredServices
    : unknown
  : Explicit;

export type TypedControllerDecorator<Provided> = <
  C extends abstract new (...args: never[]) => CheckedController<InstanceType<C>, Provided>,
>(
  target: C,
) => void;
