import type { Layer } from '../adapters/effect.js';
import type { ErrorMapping } from '../errors/error-mapping.js';

export type EffectLayer = Layer.Layer<never, unknown, never>;

export interface EffectModuleOptions {
  readonly layer?: EffectLayer;
  readonly errors?: ReadonlyArray<ErrorMapping>;
  readonly logger?: boolean;
}
