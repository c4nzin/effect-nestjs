import type { ErrorClass } from '../errors/error-matcher.js';
import { type HttpErrorTarget, mapError } from '../errors/error-mapping.js';
import { ERROR_MAPPINGS, prependMetadata } from '../metadata/metadata.js';

export function MapError<E>(
  error: ErrorClass<E>,
  to: HttpErrorTarget<E>,
): ClassDecorator & MethodDecorator;
export function MapError(tag: string, to: HttpErrorTarget): ClassDecorator & MethodDecorator;
export function MapError(
  matcher: ErrorClass | string,
  to: HttpErrorTarget,
): ClassDecorator & MethodDecorator {
  const mapping = typeof matcher === 'string' ? mapError(matcher, to) : mapError(matcher, to);
  return prependMetadata(ERROR_MAPPINGS, mapping);
}
