import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Effect } from 'effect';
import { lastValueFrom, of } from 'rxjs';
import { EffectRuntime } from '../runtime/effect-runtime.js';
import { EffectInterceptor } from './effect.interceptor.js';

const handlerReturning = (value: unknown): CallHandler => ({ handle: () => of(value) });
const handler = () => undefined;
class Owner {}

const context = {
  getType: () => 'rpc',
  getClass: () => Owner,
  getHandler: () => handler,
} as unknown as ExecutionContext;

describe('EffectInterceptor', () => {
  let runtime: EffectRuntime;
  let interceptor: EffectInterceptor;

  beforeAll(async () => {
    runtime = await EffectRuntime.create();
    interceptor = new EffectInterceptor(runtime, {});
  });

  afterAll(() => runtime.dispose());

  it('interrupts the effect when the subscriber unsubscribes', async () => {
    let interrupted = false;
    const effect = Effect.never.pipe(
      Effect.onInterrupt(() => Effect.sync(() => (interrupted = true))),
    );

    const subscription = interceptor.intercept(context, handlerReturning(effect)).subscribe();
    await new Promise((resolve) => setTimeout(resolve, 10));
    subscription.unsubscribe();
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(interrupted).toBe(true);
  });

  it('does not touch values that are not effects or generators', async () => {
    const value = { a: 1 };
    await expect(
      lastValueFrom(interceptor.intercept(context, handlerReturning(value))),
    ).resolves.toBe(value);
  });

  it('passes null through', async () => {
    await expect(
      lastValueFrom(interceptor.intercept(context, handlerReturning(null))),
    ).resolves.toBeNull();
  });
});
