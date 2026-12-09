import { DiscoveryService, Inject, Injectable, type OnModuleInit } from '../adapters/nest.js';
import { EffectRuntime } from '../runtime/effect-runtime.js';
import { RequestScopedEffectServiceError } from './bridge.errors.js';
import { EffectServiceDiscovery } from './effect-service.decorator.js';

@Injectable()
export class EffectServiceExplorer implements OnModuleInit {
  constructor(
    @Inject(DiscoveryService) private readonly discovery: DiscoveryService,
    @Inject(EffectRuntime) private readonly runtime: EffectRuntime,
  ) {}

  onModuleInit(): void {
    const wrappers = this.discovery.getProviders({ metadataKey: EffectServiceDiscovery.KEY });
    for (const wrapper of wrappers) {
      if (wrapper.isAlias) continue;
      const key = this.discovery.getMetadataByDecorator(EffectServiceDiscovery, wrapper);
      if (!key) continue;
      if (!wrapper.isDependencyTreeStatic()) throw new RequestScopedEffectServiceError(key.key);
      this.runtime.register(key, wrapper.instance);
    }
  }
}
