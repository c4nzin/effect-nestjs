import { Data, Schema } from 'effect';

export interface Todo {
  readonly id: string;
  readonly title: string;
  readonly done: boolean;
  readonly createdBy: string;
}

const Title = Schema.NonEmptyString.check(Schema.isMaxLength(100));

export const CreateTodo = Schema.Struct({
  title: Title,
});

export const UpdateTodo = Schema.Struct({
  title: Schema.optionalKey(Title),
  done: Schema.optionalKey(Schema.Boolean),
});

export const ListTodos = Schema.Struct({
  status: Schema.optionalKey(Schema.Literals(['open', 'done'])),
});

export class TodoNotFound extends Data.TaggedError('TodoNotFound')<{ readonly id: string }> {}

export class DuplicateTitle extends Data.TaggedError('DuplicateTitle')<{
  readonly title: string;
}> {}
