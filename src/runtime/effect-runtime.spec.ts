import { Context, Data, Effect, Exit, Layer } from 'effect';
import { EffectRuntime } from './effect-runtime.js';

class Counter extends Context.Service<Counter, { readonly next: () => number }>()('test/Counter') {}

class Boom extends Data.TaggedError('Boom')<{ readonly reason: string }> {}

const CounterLive = Layer.sync(Counter, () => {
  let value = 0;
  return { next: () => ++value };
});

const nextValue = Effect.gen(function* () {
  const counter = yield* Counter;
  return counter.next();
});

describe('EffectRuntime', () => {
  it('shares one layer instance across runs', async () => {
    const runtime = await EffectRuntime.create(CounterLive);

    await runtime.runPromise(nextValue);
    await expect(runtime.runPromise(nextValue)).resolves.toBe(2);
    await runtime.dispose();
  });

  it('returns typed failures through runPromiseExit', async () => {
    const runtime = await EffectRuntime.create();

    const exit = await runtime.runPromiseExit(Effect.fail(new Boom({ reason: 'nope' })));

    expect(Exit.isFailure(exit)).toBe(true);
    await runtime.dispose();
  });

  it('interrupts a running effect when the abort signal fires', async () => {
    const runtime = await EffectRuntime.create();
    const controller = new AbortController();
    let finalized = false;

    const pending = runtime.runPromiseExit(
      Effect.never.pipe(Effect.onInterrupt(() => Effect.sync(() => (finalized = true)))),
      controller.signal,
    );
    controller.abort();
    const exit = await pending;

    expect(Exit.hasInterrupts(exit)).toBe(true);
    expect(finalized).toBe(true);
    await runtime.dispose();
  });

  it('disposes only once even when called repeatedly', async () => {
    let releases = 0;
    const Scoped = Layer.effectDiscard(
      Effect.acquireRelease(Effect.void, () => Effect.sync(() => releases++)),
    );
    const runtime = await EffectRuntime.create(Scoped);

    await Promise.all([runtime.dispose(), runtime.dispose(), runtime.onApplicationShutdown()]);

    expect(releases).toBe(1);
  });
});
