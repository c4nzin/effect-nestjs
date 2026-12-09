import { Controller, Get, Post } from '@nestjs/common';
import { Effect, Schema } from 'effect';
import {
  EffectBody,
  EffectController,
  EffectParam,
  EffectQuery,
  EffectSchemaPipe,
} from '../src/index.js';
import { createApp, type TestApp } from './support/create-app.js';

const CreateUser = Schema.Struct({
  name: Schema.String,
  age: Schema.FiniteFromString,
});

const Paging = Schema.Struct({
  page: Schema.FiniteFromString,
  size: Schema.optional(Schema.FiniteFromString),
});

@EffectController('users')
class UsersController {
  @Post()
  create(@EffectBody(CreateUser) body: typeof CreateUser.Type) {
    return Effect.succeed({ name: body.name, age: body.age, ageType: typeof body.age });
  }

  @Get()
  list(@EffectQuery(Paging) paging: typeof Paging.Type) {
    return Effect.succeed(paging);
  }

  @Get('search')
  search(@EffectQuery('page', Schema.FiniteFromString) page: number) {
    return Effect.succeed({ page });
  }

  @Get(':id')
  *find(@EffectParam('id', Schema.FiniteFromString) id: number) {
    return yield* Effect.succeed({ id, idType: typeof id });
  }
}

@Controller('plain')
class PlainController {
  @Post()
  create(@EffectBody(CreateUser) body: typeof CreateUser.Type) {
    return body;
  }

  @Get(':slug')
  find(@EffectParam(Schema.Struct({ slug: Schema.String })) params: { readonly slug: string }) {
    return params;
  }
}

describe('Effect Schema validation', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createApp({ controllers: [UsersController, PlainController] });
  });

  afterAll(() => t.close());

  it('decodes and transforms a valid body', async () => {
    await t
      .http()
      .post('/users')
      .send({ name: 'Ada', age: '36' })
      .expect(201, { name: 'Ada', age: 36, ageType: 'number' });
  });

  it('answers 400 with every issue and its path for an invalid body', async () => {
    const res = await t.http().post('/users').send({ name: 1, age: 'old' }).expect(400);

    expect(res.body.statusCode).toBe(400);
    expect(res.body.message).toBe('Validation failed');
    expect(res.body.issues.map((issue: { path: unknown }) => issue.path)).toEqual([
      ['name'],
      ['age'],
    ]);
    expect(typeof res.body.issues[0].message).toBe('string');
  });

  it('reports a missing body field', async () => {
    const res = await t.http().post('/users').send({ age: '1' }).expect(400);
    expect(res.body.issues[0].path).toEqual(['name']);
  });

  it('validates the whole query object, with optional fields', async () => {
    await t.http().get('/users?page=2').expect(200, { page: 2 });
    await t.http().get('/users?page=2&size=10').expect(200, { page: 2, size: 10 });
    await t.http().get('/users?page=two').expect(400);
  });

  it('validates a single named query parameter', async () => {
    await t.http().get('/users/search?page=3').expect(200, { page: 3 });
  });

  it('validates a named route parameter inside a generator handler', async () => {
    await t.http().get('/users/7').expect(200, { id: 7, idType: 'number' });
    await t.http().get('/users/seven').expect(400);
  });

  it('works on plain Nest controllers too', async () => {
    await t
      .http()
      .post('/plain')
      .send({ name: 'Grace', age: '40' })
      .expect(201, { name: 'Grace', age: 40 });
    await t.http().get('/plain/hello').expect(200, { slug: 'hello' });
  });

  it('rejects values that are not schemas when the decorator is applied', () => {
    expect(() => new EffectSchemaPipe({} as never)).toThrow(TypeError);
    expect(() => EffectQuery('page', undefined as never)).toThrow(TypeError);
  });
});
