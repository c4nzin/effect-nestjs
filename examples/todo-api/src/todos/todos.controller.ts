import { Delete, Get, HttpCode, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { Effect } from 'effect';
import {
  EffectBody,
  EffectController,
  EffectQuery,
  HttpRequest,
  MapError,
  Span,
  Timeout,
} from 'effect-nestjs';
import { Ids } from './ids.js';
import { CreateTodo, ListTodos, TodoNotFound, UpdateTodo } from './todo.js';
import { Todos } from './todos.js';

@EffectController('todos')
@MapError(TodoNotFound, (error) => new NotFoundException(`Todo ${error.id} does not exist`))
@Timeout('3 seconds')
@Span()
export class TodosController {
  @Get()
  *list(@EffectQuery(ListTodos) query: typeof ListTodos.Type) {
    const todos = yield* Todos;
    return yield* todos.list(query.status);
  }

  @Get(':id')
  *findOne(@Param('id') id: string) {
    const todos = yield* Todos;
    return yield* todos.findById(id);
  }

  @Post()
  *create(@EffectBody(CreateTodo) body: typeof CreateTodo.Type) {
    const request = yield* HttpRequest;
    const ids = yield* Ids;
    const todos = yield* Todos;

    const todo = yield* todos.create({
      id: ids.next(),
      title: body.title,
      createdBy: request.header('x-user') ?? 'anonymous',
    });
    yield* Effect.logInfo(`todo ${todo.id} created by ${todo.createdBy}`);
    return todo;
  }

  @Patch(':id')
  *update(@Param('id') id: string, @EffectBody(UpdateTodo) changes: typeof UpdateTodo.Type) {
    const todos = yield* Todos;
    return yield* todos.update(id, changes);
  }

  @Delete(':id')
  @HttpCode(204)
  *remove(@Param('id') id: string) {
    const todos = yield* Todos;
    yield* todos.remove(id);
  }
}
