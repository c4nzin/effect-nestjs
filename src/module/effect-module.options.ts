import type { Layer } from '../adapters/effect.js';

export type EffectLayer = Layer.Layer<never, unknown, never>;

export interface EffectModuleOptions {
  readonly layer?: EffectLayer;
}
