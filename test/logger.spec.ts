import { Get, type LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Data, Effect, Layer } from 'effect';
import request from 'supertest';
import { EffectController, EffectModule } from '../src/index.js';

class Oops extends Data.TaggedError('Oops')<{}> {}

type Level = 'log' | 'error' | 'warn' | 'debug' | 'verbose' | 'fatal';

const capture = () => {
  const entries: Array<{ readonly level: Level; readonly args: ReadonlyArray<unknown> }> = [];
  const record =
    (level: Level) =>
    (...args: Array<unknown>) => {
      entries.push({ level, args });
    };
  const logger: LoggerService = {
    log: record('log'),
    error: record('error'),
    warn: record('warn'),
    debug: record('debug'),
    verbose: record('verbose'),
    fatal: record('fatal'),
  };
  const fromEffect = () => entries.filter((entry) => entry.args.at(-1) === 'Effect');
  return { logger, fromEffect };
};

@EffectController('logs')
class LogsController {
  @Get()
  *index() {
    yield* Effect.logInfo('hello', { id: 1 });
    yield* Effect.logWarning('careful');
    yield* Effect.logError('failed', new Oops()).pipe(Effect.annotateLogs('k', 'v'));
    return 'ok';
  }

  @Get('cause')
  cause() {
    return Effect.fail(new Oops()).pipe(
      Effect.tapCause((cause) => Effect.logError('with cause', cause)),
      Effect.catch(() => Effect.succeed('recovered')),
    );
  }
}

const StartupLog = Layer.effectDiscard(Effect.logInfo('layer built'));

const start = async (logger: boolean | undefined) => {
  const sink = capture();
  const moduleRef = await Test.createTestingModule({
    imports: [
      EffectModule.forRoot({
        layer: StartupLog,
        ...(logger === undefined ? {} : { logger }),
      }),
    ],
    controllers: [LogsController],
  })
    .setLogger(sink.logger)
    .compile();
  const app = moduleRef.createNestApplication();
  app.useLogger(sink.logger);
  await app.init();
  return { app, sink };
};

describe('Nest logger bridge', () => {
  it('routes Effect logs to the Nest logger with matching levels', async () => {
    const { app, sink } = await start(undefined);

    await request(app.getHttpServer()).get('/logs').expect(200, 'ok');

    const levels = sink.fromEffect().map((entry) => [entry.level, entry.args[0]]);
    expect(levels).toEqual(
      expect.arrayContaining([
        ['log', 'layer built'],
        ['log', 'hello { id: 1 }'],
        ['warn', 'careful'],
      ]),
    );
    expect(
      sink.fromEffect().some((e) => e.level === 'error' && String(e.args[0]).startsWith('failed')),
    ).toBe(true);
    await app.close();
  });

  it('includes the pretty cause when a cause is logged', async () => {
    const { app, sink } = await start(true);

    await request(app.getHttpServer()).get('/logs/cause').expect(200, 'recovered');

    const entry = sink.fromEffect().find((e) => e.args[0] === 'with cause');
    expect(entry?.level).toBe('error');
    expect(String(entry?.args[1])).toContain('Oops');
    await app.close();
  });

  it('leaves the native Effect logger in place when logger is false', async () => {
    const write = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const { app, sink } = await start(false);

    await request(app.getHttpServer()).get('/logs').expect(200, 'ok');

    expect(sink.fromEffect()).toEqual([]);
    write.mockRestore();
    await app.close();
  });
});
