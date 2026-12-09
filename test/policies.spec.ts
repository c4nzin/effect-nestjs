import {
  ArgumentsHost,
  Catch,
  ConflictException,
  Controller,
  ExceptionFilter,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  ServiceUnavailableException,
  UseFilters,
} from '@nestjs/common';
import { Data, Effect, Schedule } from 'effect';
import type { Response } from 'express';
import {
  EffectController,
  EffectPipe,
  MapError,
  mapError,
  Retry,
  Span,
  Timeout,
} from '../src/index.js';
import { createApp, type TestApp } from './support/create-app.js';

class UserNotFound extends Data.TaggedError('UserNotFound')<{ readonly id: number }> {}
class EmailTaken extends Data.TaggedError('EmailTaken')<{ readonly email: string }> {}
class DbDown extends Data.TaggedError('DbDown')<{}> {}
class Teapot extends Data.TaggedError('Teapot')<{}> {}
class Unhandled extends Data.TaggedError('Unhandled')<{ readonly secret: string }> {}

@Catch(Unhandled)
class UnhandledFilter implements ExceptionFilter {
  catch(error: Unhandled, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(HttpStatus.I_AM_A_TEAPOT)
      .json({ caughtBy: 'filter', tag: error._tag });
  }
}

const attempts = new Map<string, number>();
const countAttempt = (key: string) => {
  const n = (attempts.get(key) ?? 0) + 1;
  attempts.set(key, n);
  return n;
};

@EffectController('users')
@MapError(UserNotFound, NotFoundException)
@MapError(DbDown, ServiceUnavailableException)
class UsersController {
  @Get('missing/:id')
  missing(@Param('id', ParseIntPipe) id: number) {
    return Effect.fail(new UserNotFound({ id }));
  }

  @Get('factory/:id')
  @MapError(UserNotFound, (error) => new NotFoundException(`user ${error.id} not found`))
  factory(@Param('id', ParseIntPipe) id: number) {
    return Effect.fail(new UserNotFound({ id }));
  }

  @Get('status')
  @MapError('EmailTaken', HttpStatus.CONFLICT)
  status() {
    return Effect.fail(new EmailTaken({ email: 'a@b.c' }));
  }

  @Get('class-target')
  @MapError(EmailTaken, ConflictException)
  classTarget() {
    return Effect.fail(new EmailTaken({ email: 'a@b.c' }));
  }

  @Get('global')
  global() {
    return Effect.fail(new Teapot());
  }

  @Get('unmapped')
  @UseFilters(UnhandledFilter)
  unmapped() {
    return Effect.fail(new Unhandled({ secret: 's3cr3t' }));
  }

  @Get('db')
  db() {
    return Effect.fail(new DbDown());
  }
}

@EffectController('retry')
class RetryController {
  @Get('effect')
  @Retry(3)
  effect() {
    return Effect.suspend(() =>
      countAttempt('effect') < 3 ? Effect.fail(new DbDown()) : Effect.succeed('ok'),
    );
  }

  @Get('generator/:id')
  @Retry({ times: 3 })
  *generator(@Param('id', ParseIntPipe) id: number) {
    const n = countAttempt('generator');
    if (n < 3) return yield* Effect.fail(new DbDown());
    return { id, attempts: n };
  }

  @Get('exhausted')
  @Retry(2)
  @MapError(DbDown, ServiceUnavailableException)
  exhausted() {
    return Effect.suspend(() => (countAttempt('exhausted'), Effect.fail(new DbDown())));
  }

  @Get('only-on')
  @Retry({ times: 5, on: [DbDown] })
  @MapError(UserNotFound, NotFoundException)
  onlyOn() {
    return Effect.suspend(
      () => (countAttempt('only-on'), Effect.fail(new UserNotFound({ id: 1 }))),
    );
  }

  @Get('schedule')
  @Retry({ schedule: Schedule.spaced('5 millis'), times: 2 })
  schedule() {
    return Effect.suspend(() =>
      countAttempt('schedule') < 3 ? Effect.fail(new DbDown()) : Effect.succeed('scheduled'),
    );
  }

  @Get('backoff')
  @Retry({ times: 2, delay: '1 millis', backoff: 'exponential' })
  backoff() {
    return Effect.suspend(() =>
      countAttempt('backoff') < 3 ? Effect.fail(new DbDown()) : Effect.succeed('backed-off'),
    );
  }
}

@EffectController('timeout')
class TimeoutController {
  @Get('slow')
  @Timeout('20 millis')
  slow() {
    return Effect.sleep('1 second').pipe(Effect.as('late'));
  }

  @Get('fast')
  @Timeout('1 second')
  fast() {
    return Effect.succeed('fast');
  }

  @Get('override')
  @Timeout('20 millis')
  @MapError('TimeoutError', HttpStatus.GATEWAY_TIMEOUT)
  override() {
    return Effect.never;
  }
}

@EffectController('pipes')
@EffectPipe((self) => Effect.map(self, (value) => ({ wrapped: value })))
class PipesController {
  @Get('native')
  @EffectPipe<unknown, DbDown>((self) =>
    Effect.catchTag(self, 'DbDown', () => Effect.succeed('recovered')),
  )
  native() {
    return Effect.fail(new DbDown());
  }

  @Get('span')
  @Span({ name: 'custom.span', attributes: { feature: 'pipes' } })
  @EffectPipe((self) =>
    Effect.flatMap(self, () => Effect.map(Effect.currentSpan, (span) => span.name)),
  )
  span() {
    return Effect.succeed('ignored');
  }

  @Get('default-span')
  @Span()
  @EffectPipe((self) =>
    Effect.flatMap(self, () => Effect.map(Effect.currentSpan, (span) => span.name)),
  )
  defaultSpan() {
    return Effect.succeed('ignored');
  }
}

@Controller('plain')
class PlainController {
  @Get()
  @MapError(UserNotFound, NotFoundException)
  plain() {
    return { untouched: true };
  }
}

describe('handler policies', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createApp({
      errors: [mapError(Teapot, (error) => new HttpException(`${error._tag} brewed`, 418))],
      controllers: [
        UsersController,
        RetryController,
        TimeoutController,
        PipesController,
        PlainController,
      ],
    });
  });

  afterAll(() => t.close());
  beforeEach(() => attempts.clear());

  describe('@MapError', () => {
    it('maps a typed failure to the exception class from the class decorator', async () => {
      await t.http().get('/users/missing/7').expect(404);
    });

    it('lets a method mapping override the class mapping', async () => {
      const res = await t.http().get('/users/factory/7').expect(404);
      expect(res.body.message).toBe('user 7 not found');
    });

    it('matches by _tag string and maps to a status code', async () => {
      const res = await t.http().get('/users/status').expect(409);
      expect(res.body.message).toBe('Conflict');
    });

    it('instantiates an exception class without leaking error details', async () => {
      const res = await t.http().get('/users/class-target').expect(409);
      expect(JSON.stringify(res.body)).not.toContain('a@b.c');
    });

    it('falls back to global mappings from EffectModule.forRoot', async () => {
      const res = await t.http().get('/users/global').expect(418);
      expect(res.body.message).toBe('Teapot brewed');
    });

    it('hands unmapped failures to native Nest exception filters untouched', async () => {
      await t.http().get('/users/unmapped').expect(418, { caughtBy: 'filter', tag: 'Unhandled' });
    });

    it('keeps the second class-level mapping', async () => {
      await t.http().get('/users/db').expect(503);
    });

    it('does not affect handlers that do not return effects', async () => {
      await t.http().get('/plain').expect(200, { untouched: true });
    });

    it('rejects invalid status codes when the decorator is applied', () => {
      expect(() => MapError(UserNotFound, 42)).toThrow(RangeError);
    });
  });

  describe('@Retry', () => {
    it('retries a returned Effect', async () => {
      await t.http().get('/retry/effect').expect(200, 'ok');
      expect(attempts.get('effect')).toBe(3);
    });

    it('re-invokes generator handlers with the same piped params on each attempt', async () => {
      await t.http().get('/retry/generator/5').expect(200, { id: 5, attempts: 3 });
    });

    it('surfaces the last failure once retries are exhausted', async () => {
      await t.http().get('/retry/exhausted').expect(503);
      expect(attempts.get('exhausted')).toBe(3);
    });

    it('only retries errors listed in `on`', async () => {
      await t.http().get('/retry/only-on').expect(404);
      expect(attempts.get('only-on')).toBe(1);
    });

    it('accepts a native Effect Schedule', async () => {
      await t.http().get('/retry/schedule').expect(200, 'scheduled');
    });

    it('supports exponential backoff', async () => {
      await t.http().get('/retry/backoff').expect(200, 'backed-off');
    });

    it('validates options when the decorator is applied', () => {
      expect(() => Retry(-1)).toThrow(RangeError);
      expect(() => Retry({})).toThrow(TypeError);
    });
  });

  describe('@Timeout', () => {
    it('answers 408 by default when the effect is too slow', async () => {
      await t.http().get('/timeout/slow').expect(408);
    });

    it('does nothing when the effect is fast enough', async () => {
      await t.http().get('/timeout/fast').expect(200, 'fast');
    });

    it('can be remapped with @MapError', async () => {
      await t.http().get('/timeout/override').expect(504);
    });
  });

  describe('@EffectPipe and @Span', () => {
    it('applies native Effect operators, method pipes inside class pipes', async () => {
      await t.http().get('/pipes/native').expect(200, { wrapped: 'recovered' });
    });

    it('wraps the handler in a named span', async () => {
      await t.http().get('/pipes/span').expect(200, { wrapped: 'custom.span' });
    });

    it('derives a default span name from controller and method', async () => {
      await t
        .http()
        .get('/pipes/default-span')
        .expect(200, { wrapped: 'PipesController.defaultSpan' });
    });

    it('rejects a non-function pipe', () => {
      expect(() => EffectPipe('nope' as never)).toThrow(TypeError);
    });
  });
});
