import { Module } from '../adapters/nest.js';
import { EffectRuntime } from '../runtime/effect-runtime.js';
import { EFFECT_MODULE_OPTIONS, EffectModuleBase } from './effect-module.definition.js';
import type { EffectModuleOptions } from './effect-module.options.js';

@Module({
  providers: [
    {
      provide: EffectRuntime,
      inject: [EFFECT_MODULE_OPTIONS],
      useFactory: (options: EffectModuleOptions) =>
        EffectRuntime.create(
          options.layer,
          options.logger === undefined ? {} : { logger: options.logger },
        ),
    },
  ],
  exports: [EffectRuntime, EFFECT_MODULE_OPTIONS],
})
export class EffectModule extends EffectModuleBase {}
