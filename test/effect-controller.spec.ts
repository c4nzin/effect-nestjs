import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Body,
} from '@nestjs/common';
import { Context, Data, Effect, Layer } from 'effect';
import { of } from 'rxjs';
import { EffectController, UseEffect } from '../src/index.js';
import { createApp, type TestApp } from './support/create-app.js';

interface Todo {
  readonly id: number;
  readonly title: string;
}

class TodoNotFound extends Data.TaggedError('TodoNotFound')<{ readonly id: number }> {}

class Todos extends Context.Service<
  Todos,
  {
    readonly find: (id: number) => Effect.Effect<Todo, TodoNotFound>;
    readonly all: Effect.Effect<ReadonlyArray<Todo>>;
  }
>()('test/Todos') {}

const seed: ReadonlyArray<Todo> = [
  { id: 1, title: 'write tests' },
  { id: 2, title: 'ship it' },
];

const TodosLive = Layer.succeed(Todos, {
  find: (id) => {
    const todo = seed.find((t) => t.id === id);
    return todo ? Effect.succeed(todo) : Effect.fail(new TodoNotFound({ id }));
  },
  all: Effect.succeed(seed),
});

@EffectController('todos')
class TodosController {
  @Get()
  list() {
    return Effect.flatMap(Todos, (todos) => todos.all);
  }

  @Get('count')
  *count() {
    const todos = yield* Todos;
    const all = yield* todos.all;
    return { count: all.length };
  }

  @Get('plain')
  plain() {
    return { mode: 'plain' };
  }

  @Get('promise')
  async promise() {
    return { mode: 'promise' };
  }

  @Get('observable')
  observable() {
    return of({ mode: 'observable' });
  }

  @Get('async-effect')
  async asyncEffect() {
    return Effect.succeed({ mode: 'async-effect' });
  }

  @Get('http-error')
  httpError() {
    return Effect.fail(new NotFoundException('nothing here'));
  }

  @Get('defect')
  defect() {
    return Effect.die(new Error('bug'));
  }

  @Get(':id')
  *find(@Param('id', ParseIntPipe) id: number) {
    const todos = yield* Todos;
    return yield* todos.find(id);
  }

  @Post()
  *create(@Body() body: { readonly title: string }) {
    const todos = yield* Todos;
    const all = yield* todos.all;
    return { id: all.length + 1, title: body.title };
  }
}

@Controller('opt-in')
class OptInController {
  @Get('effect')
  @UseEffect()
  effect() {
    return Effect.succeed('ran');
  }
}

@Controller('class-opt-in')
@UseEffect()
class ClassOptInController {
  @Get()
  *index() {
    return yield* Effect.succeed('ran');
  }
}

@EffectController()
class RootController {
  @Get('root')
  root() {
    return Effect.succeed('root');
  }
}

@EffectController({ path: 'with-options' })
class OptionsController {
  @Get()
  index() {
    return Effect.succeed('options');
  }
}

describe('@EffectController', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createApp({
      layer: TodosLive,
      controllers: [
        TodosController,
        OptInController,
        ClassOptInController,
        RootController,
        OptionsController,
      ],
    });
  });

  afterAll(() => t.close());

  it('runs an Effect returned by a handler', async () => {
    const res = await t.http().get('/todos').expect(200);
    expect(res.body).toEqual(seed);
  });

  it('runs generator handlers with yield* access to services', async () => {
    await t.http().get('/todos/count').expect(200, { count: 2 });
  });

  it('keeps Nest pipes and parameter decorators working on generator handlers', async () => {
    await t.http().get('/todos/2').expect(200, { id: 2, title: 'ship it' });
  });

  it('keeps @Body and the default POST status on generator handlers', async () => {
    await t.http().post('/todos').send({ title: 'new' }).expect(201, { id: 3, title: 'new' });
  });

  it.each(['plain', 'promise', 'observable', 'async-effect'])(
    'passes %s results through',
    async (mode) => {
      await t.http().get(`/todos/${mode}`).expect(200, { mode });
    },
  );

  it('lets an HttpException failure keep its status', async () => {
    const res = await t.http().get('/todos/http-error').expect(404);
    expect(res.body.message).toBe('nothing here');
  });

  it('answers 500 for an unmapped typed failure', async () => {
    await t.http().get('/todos/99').expect(500);
  });

  it('answers 500 for a defect without leaking its message', async () => {
    const res = await t.http().get('/todos/defect').expect(500);
    expect(JSON.stringify(res.body)).not.toContain('bug');
  });

  it('supports @UseEffect on a single method of a plain controller', async () => {
    await t.http().get('/opt-in/effect').expect(200, 'ran');
  });

  it('supports @UseEffect on a plain controller class', async () => {
    await t.http().get('/class-opt-in').expect(200, 'ran');
  });

  it('supports @EffectController without a prefix', async () => {
    await t.http().get('/root').expect(200, 'root');
  });

  it('supports @EffectController with ControllerOptions', async () => {
    await t.http().get('/with-options').expect(200, 'options');
  });
});
