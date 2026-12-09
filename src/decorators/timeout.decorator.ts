import type { Duration } from '../adapters/effect.js';
import { setMetadata, TIMEOUT } from '../metadata/metadata.js';

export function Timeout(duration: Duration.Input): MethodDecorator & ClassDecorator {
  return setMetadata(TIMEOUT, duration);
}
