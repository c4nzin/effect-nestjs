import { Context, Effect, Layer, Ref } from 'effect';
import { DuplicateTitle, type Todo, TodoNotFound } from './todo.js';

export interface NewTodo {
  readonly id: string;
  readonly title: string;
  readonly createdBy: string;
}

export interface TodoChanges {
  readonly title?: string;
  readonly done?: boolean;
}

export class Todos extends Context.Service<
  Todos,
  {
    readonly list: (status?: 'open' | 'done') => Effect.Effect<ReadonlyArray<Todo>>;
    readonly findById: (id: string) => Effect.Effect<Todo, TodoNotFound>;
    readonly create: (todo: NewTodo) => Effect.Effect<Todo, DuplicateTitle>;
    readonly update: (
      id: string,
      changes: TodoChanges,
    ) => Effect.Effect<Todo, TodoNotFound | DuplicateTitle>;
    readonly remove: (id: string) => Effect.Effect<void, TodoNotFound>;
  }
>()('todo-api/Todos') {}

// An in-memory store. A real app would open a database connection here; the
// acquire/release pair shows where that happens and when it is closed again.
export const TodosInMemory = Layer.effect(
  Todos,
  Effect.gen(function* () {
    const store = yield* Effect.acquireRelease(
      Effect.tap(Ref.make(new Map<string, Todo>()), () => Effect.logInfo('todo store opened')),
      () => Effect.logInfo('todo store closed'),
    );

    const findById = (id: string) =>
      Effect.flatMap(Ref.get(store), (todos) => {
        const todo = todos.get(id);
        return todo ? Effect.succeed(todo) : Effect.fail(new TodoNotFound({ id }));
      });

    const ensureUniqueTitle = (title: string, exceptId?: string) =>
      Effect.flatMap(Ref.get(store), (todos) =>
        [...todos.values()].some((todo) => todo.title === title && todo.id !== exceptId)
          ? Effect.fail(new DuplicateTitle({ title }))
          : Effect.void,
      );

    const save = (todo: Todo) =>
      Effect.as(
        Ref.update(store, (todos) => new Map(todos).set(todo.id, todo)),
        todo,
      );

    return {
      list: (status) =>
        Effect.map(Ref.get(store), (todos) =>
          [...todos.values()].filter(
            (todo) => status === undefined || todo.done === (status === 'done'),
          ),
        ),

      findById,

      create: (input) =>
        Effect.gen(function* () {
          yield* ensureUniqueTitle(input.title);
          return yield* save({ ...input, done: false });
        }),

      update: (id, changes) =>
        Effect.gen(function* () {
          const todo = yield* findById(id);
          if (changes.title !== undefined) yield* ensureUniqueTitle(changes.title, id);
          return yield* save({ ...todo, ...changes });
        }),

      remove: (id) =>
        Effect.gen(function* () {
          yield* findById(id);
          yield* Ref.update(store, (todos) => {
            const next = new Map(todos);
            next.delete(id);
            return next;
          });
        }),
    };
  }),
);
