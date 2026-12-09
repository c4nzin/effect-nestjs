import { setMetadata, SPAN } from '../metadata/metadata.js';

export interface SpanOptions {
  readonly name?: string;
  readonly attributes?: Readonly<Record<string, unknown>>;
}

export function Span(nameOrOptions: string | SpanOptions = {}): MethodDecorator & ClassDecorator {
  const options = typeof nameOrOptions === 'string' ? { name: nameOrOptions } : nameOrOptions;
  return setMetadata(SPAN, options);
}
