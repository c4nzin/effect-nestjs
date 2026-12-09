import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  Body,
  type CanActivate,
  type ExecutionContext,
  Get,
  Injectable,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Effect } from 'effect';
import { EffectController, HttpRequest, NestContext } from '../src/index.js';
import { createApp, type TestApp } from './support/create-app.js';

interface AuthedRequest {
  user?: { readonly id: string };
}

@Injectable()
class FakeAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest<AuthedRequest>().user = { id: 'u-1' };
    return true;
  }
}

const lifecycle = {
  started: 0,
  interrupted: 0,
  reset() {
    this.started = 0;
    this.interrupted = 0;
  },
};

@EffectController('ctx')
class ContextController {
  @Post('echo/:id')
  *echo(@Param('id') _id: string, @Query() _query: unknown, @Body() _body: unknown) {
    const req = yield* HttpRequest;
    return {
      method: req.method,
      url: req.url,
      params: req.params,
      query: req.query,
      body: req.body,
      header: req.header('X-Trace-Id'),
      missing: req.header('x-missing') ?? null,
    };
  }

  @Get('user')
  @UseGuards(FakeAuthGuard)
  *user() {
    const context = yield* NestContext;
    return {
      user: context.switchToHttp().getRequest<AuthedRequest>().user,
      handler: context.getHandler().name,
    };
  }

  @Get('slow')
  slow() {
    return Effect.sync(() => lifecycle.started++).pipe(
      Effect.andThen(Effect.sleep('5 seconds')),
      Effect.as('done'),
      Effect.onInterrupt(() => Effect.sync(() => lifecycle.interrupted++)),
    );
  }

  @Get('fast')
  fast() {
    return Effect.succeed('fast');
  }
}

const waitFor = async (predicate: () => boolean, timeoutMs = 2000): Promise<void> => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error('condition not met in time');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

describe('request context', () => {
  let t: TestApp;
  let port: number;

  beforeAll(async () => {
    t = await createApp({ controllers: [ContextController] });
    await t.app.listen(0);
    port = (t.app.getHttpServer().address() as AddressInfo).port;
  });

  afterAll(() => t.close());
  beforeEach(() => lifecycle.reset());

  it('exposes the HTTP request through the HttpRequest service', async () => {
    const res = await t
      .http()
      .post('/ctx/echo/42?page=2')
      .set('X-Trace-Id', 'trace-1')
      .send({ name: 'Ada' })
      .expect(201);

    expect(res.body).toEqual({
      method: 'POST',
      url: '/ctx/echo/42?page=2',
      params: { id: '42' },
      query: { page: '2' },
      body: { name: 'Ada' },
      header: 'trace-1',
      missing: null,
    });
  });

  it('exposes the native Nest ExecutionContext, including what guards attached', async () => {
    await t
      .http()
      .get('/ctx/user')
      .expect(200, { user: { id: 'u-1' }, handler: 'user' });
  });

  it('interrupts the running effect when the client disconnects', async () => {
    const req = httpRequest({ port, path: '/ctx/slow' });
    req.on('error', () => undefined);
    req.end();

    await waitFor(() => lifecycle.started === 1);
    req.destroy();

    await waitFor(() => lifecycle.interrupted === 1);
  });

  it('keeps serving requests after a client disconnected', async () => {
    await t.http().get('/ctx/fast').expect(200, 'fast');
  });
});
