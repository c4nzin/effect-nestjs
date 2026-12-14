# todo-api

A small to-do API built with `effect-nestjs`. It is a complete Nest application, and the repository's tests run it on every change, so the code here always works with the current version of the package.

## Run it

From the repository root:

```bash
pnpm install
pnpm example
```

The API listens on port 3000 (set `PORT` to change it).

```bash
$ curl -X POST localhost:3000/todos -H 'content-type: application/json' -H 'x-user: ada' -d '{"title":"Try effect-nestjs"}'
{"id":"6f1c…","title":"Try effect-nestjs","createdBy":"ada","done":false}

$ curl -X PATCH localhost:3000/todos/6f1c… -H 'content-type: application/json' -d '{"done":true}'
$ curl 'localhost:3000/todos?status=done'
$ curl -X DELETE localhost:3000/todos/6f1c…

$ curl localhost:3000/todos/nope
{"message":"Todo nope does not exist","error":"Not Found","statusCode":404}

$ curl -X POST localhost:3000/todos -H 'content-type: application/json' -d '{"title":""}'
{"statusCode":400,"message":"Validation failed","issues":[{"path":["title"],"message":"Expected a value with a length of at least 1"}]}
```

Stop it with Ctrl+C and the log shows `todo store closed`: the layer's resources are released on shutdown.

## What to look at

| File | What it shows |
| ---- | ------------- |
| [`src/todos/todos.ts`](src/todos/todos.ts) | The `Todos` service and its layer. Plain Effect, with `acquireRelease` where a real app would open a database connection. |
| [`src/todos/todo.ts`](src/todos/todo.ts) | Effect Schemas for the request bodies and query, and the typed errors. |
| [`src/todos/todos.controller.ts`](src/todos/todos.controller.ts) | Generator handlers, `@EffectBody` / `@EffectQuery` validation, `@MapError` with a custom message, `@Timeout` and `@Span` on the whole controller, and `HttpRequest` to read a header. |
| [`src/todos/ids.ts`](src/todos/ids.ts) | A Nest provider used as an Effect service with `@EffectService`. |
| [`src/app.layer.ts`](src/app.layer.ts) | The app's layer, registered so that a handler using a missing service does not compile. |
| [`src/app.module.ts`](src/app.module.ts) | `EffectModule.forRoot` with an app-wide error mapping (`DuplicateTitle` → 409). |
| [`test/todos.spec.ts`](test/todos.spec.ts) | End-to-end tests with supertest, replacing the random ids with predictable ones through `overrideProvider`. |

## Using it as a starting point

Copy the folder into a new project and install the dependencies:

```bash
npm install effect-nestjs effect @nestjs/common @nestjs/core @nestjs/platform-express reflect-metadata rxjs
```

The `tsconfig.json` here extends the repository's; in your own project, set `experimentalDecorators` and `emitDecoratorMetadata`, and use `"module": "nodenext"`, since the package is ESM only.
