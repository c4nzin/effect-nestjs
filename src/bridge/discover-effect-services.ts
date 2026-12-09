import type { DiscoveryService } from '../adapters/nest.js';
import type { DiscoveredServices } from '../runtime/effect-runtime.js';
import { RequestScopedEffectServiceError } from './bridge.errors.js';
import type { EffectServiceKey } from './effect-service-key.js';
import { EffectServiceDiscovery } from './effect-service.decorator.js';

export const discoverEffectServices = (discovery: DiscoveryService): DiscoveredServices => {
  const services: Array<readonly [EffectServiceKey, unknown]> = [];
  for (const wrapper of discovery.getProviders({ metadataKey: EffectServiceDiscovery.KEY })) {
    if (wrapper.isAlias) continue;
    const key = discovery.getMetadataByDecorator(EffectServiceDiscovery, wrapper);
    if (!key) continue;
    if (!wrapper.isDependencyTreeStatic()) throw new RequestScopedEffectServiceError(key.key);
    services.push([key, wrapper.instance]);
  }
  return services;
};
