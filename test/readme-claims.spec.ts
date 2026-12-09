import {
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  type PipeTransform,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Context, Data, Effect } from 'effect';
import request from 'supertest';
import { EffectController, EffectModule, EffectService, MapError, Retry } from '../src/index.js';

class Missing extends Data.TaggedError('Missing')<{}> {}
class Flaky extends Data.TaggedError('Flaky')<{}> {}

class Greeter extends Context.Service<Greeter, { readonly greet: () => string }>()(
  'readme/Greeter',
) {}

@EffectService(Greeter)
class RealGreeter {
  greet() {
    return 'real';
  }
}

let pipeCalls = 0;
let attempts = 0;

@Injectable()
class CountingPipe implements PipeTransform {
  transform(value: unknown) {
    pipeCalls++;
    return value;
  }
}

@EffectController('readme')
@MapError(Missing, NotFoundException)
class ReadmeController {
  @Get('missing')
  missing() {
    return Effect.fail(new Missing());
  }

  @Get('retry/:id')
  @Retry({ times: 2, on: [Flaky] })
  *retry(@Param('id', CountingPipe) id: string) {
    attempts++;
    if (attempts < 3) return yield* Effect.fail(new Flaky());
    return id;
  }

  @Get('greet')
  *greet() {
    const greeter = yield* Greeter;
    return greeter.greet();
  }
}

@Module({ providers: [RealGreeter], controllers: [ReadmeController] })
class ReadmeModule {}

describe('README claims', () => {
  it('answers a mapped exception class with the standard Nest body', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [EffectModule.forRoot({}), ReadmeModule],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();

    await request(app.getHttpServer())
      .get('/readme/missing')
      .expect(404, { message: 'Not Found', statusCode: 404 });
    await app.close();
  });

  it('runs pipes again on every retry attempt', async () => {
    pipeCalls = 0;
    attempts = 0;
    const moduleRef = await Test.createTestingModule({
      imports: [EffectModule.forRoot({}), ReadmeModule],
    }).compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();

    await request(app.getHttpServer()).get('/readme/retry/7').expect(200, '7');
    expect([attempts, pipeCalls]).toEqual([3, 3]);
    await app.close();
  });

  it('lets tests replace an @EffectService with overrideProvider', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [EffectModule.forRoot({}), ReadmeModule],
    })
      .overrideProvider(RealGreeter)
      .useValue({ greet: () => 'fake' })
      .compile();
    const app = moduleRef.createNestApplication({ logger: false });
    await app.init();

    await request(app.getHttpServer()).get('/readme/greet').expect(200, 'fake');
    await app.close();
  });
});
