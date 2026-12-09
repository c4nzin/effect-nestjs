import type { Provider } from '../adapters/nest.js';
import { EffectRuntime } from '../runtime/effect-runtime.js';
import { InvalidEffectFeatureError } from './bridge.errors.js';
import {
  type EffectServiceKey,
  effectServiceToken,
  isEffectServiceKey,
} from './effect-service-key.js';

export interface FeatureProviders {
  readonly providers: ReadonlyArray<Provider>;
  readonly exports: ReadonlyArray<symbol>;
}

const forServiceKey = (key: EffectServiceKey): Provider => ({
  provide: effectServiceToken(key),
  inject: [EffectRuntime],
  useFactory: (runtime: EffectRuntime) => runtime.service(key),
});

export const featureProviders = (keys: ReadonlyArray<EffectServiceKey>): FeatureProviders => {
  for (const key of keys) {
    if (!isEffectServiceKey(key)) throw new InvalidEffectFeatureError(key);
  }
  return {
    providers: keys.map(forServiceKey),
    exports: keys.map(effectServiceToken),
  };
};
