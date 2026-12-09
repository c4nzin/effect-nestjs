import { Context } from '../adapters/effect.js';

export type HttpHeaders = Readonly<Record<string, string | ReadonlyArray<string> | undefined>>;

export interface HttpRequestShape {
  readonly method: string;
  readonly url: string;
  readonly headers: HttpHeaders;
  readonly params: Readonly<Record<string, string>>;
  readonly query: Readonly<Record<string, unknown>>;
  readonly body: unknown;
  readonly ip: string | undefined;
  readonly raw: unknown;
  header(name: string): string | undefined;
}

export class HttpRequest extends Context.Service<HttpRequest, HttpRequestShape>()(
  'effect-nestjs/HttpRequest',
) {}

export interface RawRequest {
  readonly method?: string;
  readonly url?: string;
  readonly originalUrl?: string;
  readonly headers?: HttpHeaders;
  readonly params?: Record<string, string>;
  readonly query?: Record<string, unknown>;
  readonly body?: unknown;
  readonly ip?: string;
}

const EMPTY: Readonly<Record<string, never>> = Object.freeze({});

class HttpRequestView implements HttpRequestShape {
  constructor(readonly raw: RawRequest) {}

  get method(): string {
    return this.raw.method ?? 'GET';
  }

  get url(): string {
    return this.raw.originalUrl ?? this.raw.url ?? '/';
  }

  get headers(): HttpHeaders {
    return this.raw.headers ?? EMPTY;
  }

  get params(): Readonly<Record<string, string>> {
    return this.raw.params ?? EMPTY;
  }

  get query(): Readonly<Record<string, unknown>> {
    return this.raw.query ?? EMPTY;
  }

  get body(): unknown {
    return this.raw.body;
  }

  get ip(): string | undefined {
    return this.raw.ip;
  }

  header(name: string): string | undefined {
    const value = this.headers[name.toLowerCase()];
    return typeof value === 'string' ? value : value?.[0];
  }

  toJSON(): Omit<HttpRequestShape, 'raw' | 'header'> {
    const { method, url, headers, params, query, body, ip } = this;
    return { method, url, headers, params, query, body, ip };
  }
}

export const toHttpRequest = (raw: RawRequest): HttpRequestShape => new HttpRequestView(raw);
