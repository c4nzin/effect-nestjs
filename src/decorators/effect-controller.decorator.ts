import {
  applyDecorators,
  Controller,
  type ControllerOptions,
  UseInterceptors,
} from '../adapters/nest.js';
import { EffectInterceptor } from '../interceptor/effect.interceptor.js';

export function UseEffect(): ClassDecorator & MethodDecorator {
  return UseInterceptors(EffectInterceptor);
}

export function EffectController(): ClassDecorator;
export function EffectController(prefix: string | string[]): ClassDecorator;
export function EffectController(options: ControllerOptions): ClassDecorator;
export function EffectController(
  prefixOrOptions?: string | string[] | ControllerOptions,
): ClassDecorator {
  const controller =
    prefixOrOptions === undefined
      ? Controller()
      : typeof prefixOrOptions === 'string' || Array.isArray(prefixOrOptions)
        ? Controller(prefixOrOptions)
        : Controller(prefixOrOptions);
  return applyDecorators(controller, UseEffect());
}
