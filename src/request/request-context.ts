import { Context } from '../adapters/effect.js';
import type { ExecutionContext } from '../adapters/nest.js';
import { HttpRequest, type RawRequest, toHttpRequest } from './http-request.js';
import { NestContext } from './nest-context.js';

const HTTP = 'http';

export type RequestServices = Context.Context<never>;

export const requestServices = (context: ExecutionContext): RequestServices => {
  const nest = Context.make(NestContext, context);
  if (context.getType() !== HTTP) return nest;
  return Context.add(
    nest,
    HttpRequest,
    toHttpRequest(context.switchToHttp().getRequest<RawRequest>()),
  );
};

interface ClosableResponse {
  readonly writableFinished?: boolean;
  readonly once: (event: 'close', listener: () => void) => unknown;
  readonly removeListener: (event: 'close', listener: () => void) => unknown;
}

const NOOP = (): void => undefined;

const rawResponse = (context: ExecutionContext): ClosableResponse | undefined => {
  if (context.getType() !== HTTP) return undefined;
  const response = context.switchToHttp().getResponse<{ readonly raw?: unknown } | undefined>();
  const raw = (response?.raw ?? response) as Partial<ClosableResponse> | undefined;
  return typeof raw?.once === 'function' && typeof raw.removeListener === 'function'
    ? (raw as ClosableResponse)
    : undefined;
};

export const onClientDisconnect = (context: ExecutionContext, abort: () => void): (() => void) => {
  const response = rawResponse(context);
  if (!response) return NOOP;
  const listener = (): void => {
    if (!response.writableFinished) abort();
  };
  response.once('close', listener);
  return () => {
    response.removeListener('close', listener);
  };
};
