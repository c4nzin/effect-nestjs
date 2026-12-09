import { DiscoveryService, Inject, Injectable } from '../adapters/nest.js';
import { type EffectServiceKey, effectServiceToken } from './effect-service-key.js';

export type EffectServiceClass<S = unknown> = abstract new (...args: never[]) => S;

export const EffectServiceDiscovery = DiscoveryService.createDecorator<EffectServiceKey>();

export function EffectService<S>(
  key: EffectServiceKey<S>,
): <C extends EffectServiceClass<S>>(target: C) => void {
  return (target) => {
    Injectable()(target);
    EffectServiceDiscovery(key)(target);
  };
}

export function InjectEffect(key: EffectServiceKey): ParameterDecorator & PropertyDecorator {
  return Inject(effectServiceToken(key));
}
