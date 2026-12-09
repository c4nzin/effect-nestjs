import { DiscoveryModule, DiscoveryService, type DynamicModule, Module } from '../adapters/nest.js';
import { discoverEffectServices } from '../bridge/discover-effect-services.js';
import type { EffectServiceKey } from '../bridge/effect-service-key.js';
import { EffectServiceExplorer } from '../bridge/effect-service.explorer.js';
import { featureProviders } from '../bridge/feature-providers.js';
import { EffectRuntime } from '../runtime/effect-runtime.js';
import { EffectFeatureModule } from './effect-feature.module.js';
import { EFFECT_MODULE_OPTIONS, EffectModuleBase } from './effect-module.definition.js';
import type { EffectModuleOptions } from './effect-module.options.js';

@Module({
  imports: [DiscoveryModule],
  providers: [
    EffectServiceExplorer,
    {
      provide: EffectRuntime,
      inject: [EFFECT_MODULE_OPTIONS, DiscoveryService],
      useFactory: async (options: EffectModuleOptions, discovery: DiscoveryService) => {
        const runtime = await EffectRuntime.create(
          options.layer,
          options.logger === undefined ? {} : { logger: options.logger },
        );
        runtime.useServiceDiscovery(() => discoverEffectServices(discovery));
        return runtime;
      },
    },
  ],
  exports: [EffectRuntime, EFFECT_MODULE_OPTIONS],
})
export class EffectModule extends EffectModuleBase {
  static forFeature(keys: ReadonlyArray<EffectServiceKey>): DynamicModule {
    const { providers, exports } = featureProviders(keys);
    return { module: EffectFeatureModule, providers: [...providers], exports: [...exports] };
  }
}
