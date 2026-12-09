import {
  applyDecorators,
  Controller,
  type ControllerOptions,
  UseInterceptors,
} from '../adapters/nest.js';
import { EffectInterceptor } from '../interceptor/effect.interceptor.js';
import type { ProvidedFor, TypedControllerDecorator } from '../typing/requirements.js';

export function UseEffect(): ClassDecorator & MethodDecorator {
  return UseInterceptors(EffectInterceptor);
}

const controllerFor = (prefixOrOptions?: string | string[] | ControllerOptions): ClassDecorator => {
  if (prefixOrOptions === undefined) return Controller();
  if (typeof prefixOrOptions === 'string' || Array.isArray(prefixOrOptions)) {
    return Controller(prefixOrOptions);
  }
  return Controller(prefixOrOptions);
};

export function EffectController<Provided = never>(): TypedControllerDecorator<
  ProvidedFor<Provided>
>;
export function EffectController<Provided = never>(
  prefix: string | string[],
): TypedControllerDecorator<ProvidedFor<Provided>>;
export function EffectController<Provided = never>(
  options: ControllerOptions,
): TypedControllerDecorator<ProvidedFor<Provided>>;
export function EffectController(
  prefixOrOptions?: string | string[] | ControllerOptions,
): (target: abstract new (...args: never[]) => object) => void {
  const decorate = applyDecorators(controllerFor(prefixOrOptions), UseEffect());
  return (target) => {
    decorate(target);
  };
}
