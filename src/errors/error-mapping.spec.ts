import { HttpException, NotFoundException } from '@nestjs/common';
import { Data } from 'effect';
import { findMapping, mapError } from './error-mapping.js';
import { matchesError } from './error-matcher.js';

class Missing extends Data.TaggedError('Missing')<{}> {}

describe('mapError', () => {
  it('rejects matchers that are neither a class nor a tag', () => {
    expect(() => mapError(42 as never, 404)).toThrow(TypeError);
  });

  it('accepts the HttpException base class itself', () => {
    expect(mapError(Missing, HttpException).toHttp(new Missing())).toBeInstanceOf(HttpException);
  });

  it('builds a status exception with the standard reason phrase', () => {
    const exception = mapError('Missing', 404).toHttp(new Missing());
    expect([exception.getStatus(), exception.message]).toEqual([404, 'Not Found']);
  });

  it('returns the first matching mapping', () => {
    const first = mapError(Missing, NotFoundException);
    expect(findMapping([first, mapError('Missing', 410)], new Missing())).toBe(first);
  });
});

describe('matchesError', () => {
  it.each([null, undefined, 'Missing', 42])('never matches a tag against %s', (value) => {
    expect(matchesError('Missing', value)).toBe(false);
  });
});
