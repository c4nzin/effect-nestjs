import type { DiscoveryService } from '../adapters/nest.js';
import type { DiscoveredServices } from '../runtime/effect-runtime.js';
import { RequestScopedEffectServiceError } from './bridge.errors.js';
import type { EffectServiceKey } from './effect-service-key.js';
import { EffectServiceDiscovery } from './effect-service.decorator.js';

const keyOf = (owner: unknown): EffectServiceKey | undefined =>
  typeof owner === 'function'
    ? (Reflect.getMetadata(EffectServiceDiscovery.KEY, owner) as EffectServiceKey | undefined)
    : undefined;

export const discoverEffectServices = (discovery: DiscoveryService): DiscoveredServices => {
  const services: Array<readonly [EffectServiceKey, unknown]> = [];
  for (const wrapper of discovery.getProviders()) {
    if (wrapper.isAlias) continue;
    const key = keyOf(wrapper.token) ?? keyOf(wrapper.metatype);
    if (!key) continue;
    if (!wrapper.isDependencyTreeStatic()) throw new RequestScopedEffectServiceError(key.key);
    services.push([key, wrapper.instance]);
  }
  return services;
};
