import { ConfigurableModuleBuilder } from '../adapters/nest.js';
import type { EffectModuleOptions } from './effect-module.options.js';

export interface EffectModuleExtras {
  readonly isGlobal: boolean;
}

export const {
  ConfigurableModuleClass: EffectModuleBase,
  MODULE_OPTIONS_TOKEN: EFFECT_MODULE_OPTIONS,
  OPTIONS_TYPE: EFFECT_MODULE_OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE: EFFECT_MODULE_ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<EffectModuleOptions>({ moduleName: 'Effect' })
  .setClassMethodName('forRoot')
  .setExtras<EffectModuleExtras>({ isGlobal: true }, (definition, extras) => ({
    ...definition,
    global: extras.isGlobal,
  }))
  .build();

export type EffectModuleSyncOptions = typeof EFFECT_MODULE_OPTIONS_TYPE;
export type EffectModuleAsyncOptions = typeof EFFECT_MODULE_ASYNC_OPTIONS_TYPE;
