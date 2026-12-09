import { STATUS_CODES } from 'node:http';
import { HttpException } from '../adapters/nest.js';
import { type ErrorClass, type ErrorMatcher, matchesError } from './error-matcher.js';

export type HttpExceptionClass = new (...args: never[]) => HttpException;

export type HttpErrorTarget<E = unknown> =
  HttpExceptionClass | number | ((error: E) => HttpException);

export interface ErrorMapping {
  readonly matcher: ErrorMatcher;
  readonly toHttp: (error: unknown) => HttpException;
}

const MIN_STATUS = 100;
const MAX_STATUS = 599;

const isHttpExceptionClass = (value: unknown): value is HttpExceptionClass =>
  typeof value === 'function' &&
  (value === HttpException || value.prototype instanceof HttpException);

const fromStatus = (status: number): (() => HttpException) => {
  if (!Number.isInteger(status) || status < MIN_STATUS || status > MAX_STATUS) {
    throw new RangeError(`effect-nestjs: ${status} is not a valid HTTP status code`);
  }
  const message = STATUS_CODES[status] ?? 'Error';
  return () => new HttpException(message, status);
};

const toFactory = <E>(target: HttpErrorTarget<E>): ((error: unknown) => HttpException) => {
  if (typeof target === 'number') return fromStatus(target);
  if (isHttpExceptionClass(target)) {
    const Exception = target as new () => HttpException;
    return () => new Exception();
  }
  return target as (error: unknown) => HttpException;
};

export function mapError<E>(error: ErrorClass<E>, to: HttpErrorTarget<E>): ErrorMapping;
export function mapError(tag: string, to: HttpErrorTarget): ErrorMapping;
export function mapError(matcher: ErrorMatcher, to: HttpErrorTarget): ErrorMapping {
  if (typeof matcher !== 'string' && typeof matcher !== 'function') {
    throw new TypeError('effect-nestjs: mapError expects an error class or a _tag string');
  }
  return { matcher, toHttp: toFactory(to) };
}

export const findMapping = (
  mappings: ReadonlyArray<ErrorMapping>,
  error: unknown,
): ErrorMapping | undefined => mappings.find((mapping) => matchesError(mapping.matcher, error));
