export type ErrorClass<E = unknown> = abstract new (...args: never[]) => E;

export type ErrorMatcher<E = unknown> = ErrorClass<E> | string;

const tagOf = (error: unknown): unknown =>
  typeof error === 'object' && error !== null
    ? (error as { readonly _tag?: unknown })._tag
    : undefined;

export const matchesError = (matcher: ErrorMatcher, error: unknown): boolean =>
  typeof matcher === 'string' ? tagOf(error) === matcher : error instanceof matcher;

export const matchesAny = (matchers: ReadonlyArray<ErrorMatcher>, error: unknown): boolean =>
  matchers.some((matcher) => matchesError(matcher, error));
