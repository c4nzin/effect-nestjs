import { EventEmitter } from 'node:events';
import type { ExecutionContext } from '@nestjs/common';
import { onClientDisconnect } from './request-context.js';
import { toHttpRequest } from './http-request.js';

class FakeResponse extends EventEmitter {
  writableFinished = false;
}

const httpContext = (response: unknown) =>
  ({
    getType: () => 'http',
    switchToHttp: () => ({ getResponse: () => response }),
  }) as unknown as ExecutionContext;

describe('onClientDisconnect', () => {
  it('aborts when the response closes before it finished', () => {
    const response = new FakeResponse();
    const abort = vi.fn();
    onClientDisconnect(httpContext(response), abort);

    response.emit('close');

    expect(abort).toHaveBeenCalledOnce();
  });

  it('does not abort when the response already finished', () => {
    const response = new FakeResponse();
    const abort = vi.fn();
    onClientDisconnect(httpContext(response), abort);

    response.writableFinished = true;
    response.emit('close');

    expect(abort).not.toHaveBeenCalled();
  });

  it('removes its listener when stopped so nothing leaks', () => {
    const response = new FakeResponse();
    const stop = onClientDisconnect(httpContext(response), vi.fn());

    stop();

    expect(response.listenerCount('close')).toBe(0);
  });

  it('listens on the raw response of adapters that wrap it', () => {
    const raw = new FakeResponse();
    const abort = vi.fn();
    onClientDisconnect(httpContext({ raw }), abort);

    raw.emit('close');

    expect(abort).toHaveBeenCalledOnce();
  });

  it('is a no-op outside HTTP and for responses without events', () => {
    const rpc = { getType: () => 'rpc' } as unknown as ExecutionContext;
    expect(() => onClientDisconnect(rpc, vi.fn())()).not.toThrow();
    expect(() => onClientDisconnect(httpContext({}), vi.fn())()).not.toThrow();
  });
});

describe('toHttpRequest', () => {
  it('fills safe defaults for a bare request', () => {
    const req = toHttpRequest({});
    expect([req.method, req.url, req.params, req.query, req.header('x')]).toEqual([
      'GET',
      '/',
      {},
      {},
      undefined,
    ]);
  });

  it('returns the first value of a repeated header', () => {
    expect(toHttpRequest({ headers: { accept: ['a', 'b'] } }).header('Accept')).toBe('a');
  });
});
