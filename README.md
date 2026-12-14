<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/c4nzin/effect-nestjs/HEAD/.github/assets/logo-dark.png">
    <img src="https://raw.githubusercontent.com/c4nzin/effect-nestjs/HEAD/.github/assets/logo.png" alt="effect-nestjs" width="560">
  </picture>
</h1>

<p align="center">Write NestJS handlers with <a href="https://effect.website">Effect</a>, using the decorators you already know.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/effect-nestjs"><img src="https://img.shields.io/npm/v/effect-nestjs" alt="npm version"></a>
  <a href="https://github.com/c4nzin/effect-nestjs/actions/workflows/ci.yml"><img src="https://github.com/c4nzin/effect-nestjs/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/npm/l/effect-nestjs" alt="license"></a>
</p>

```ts
@EffectController('users')
@MapError(UserNotFound, NotFoundException)
export class UsersController {
  @Get(':id')
  @Retry({ times: 3, on: [DatabaseError] })
  @Timeout('5 seconds')
  *findOne(@Param('id') id: string) {
    const users = yield* Users;
    return yield* users.findById(id);
  }
}
```

## Why this exists

NestJS gives an application its shape: modules, controllers, guards, pipes, dependency injection. Effect gives the code inside it things a `Promise` doesn't have: errors you can see in the type, retries and timeouts that compose, cancellation that actually stops work, and resources that are always released.

You can already use both together. In practice it looks like this in every controller:

```ts
@Get(':id')
async findOne(@Param('id') id: string) {
  const exit = await Effect.runPromiseExit(
    getUser(id).pipe(Effect.provide(AppLive), Effect.retry({ times: 3 }), Effect.timeout('5 seconds')),
  );
  if (Exit.isSuccess(exit)) return exit.value;
  const error = Cause.squash(exit.cause);
  if (error instanceof UserNotFound) throw new NotFoundException();
  throw error;
}
```

You provide the layer on every request, you rebuild it more often than you meant to, you write the error mapping by hand, and if the client disconnects the effect keeps running anyway.

This package handles that glue. The layer is built once, when the app starts. Handlers return effects, or are generators. Errors are mapped with a decorator. When a request is abandoned, its fiber is interrupted. Nothing else changes: pipes, guards, interceptors and exception filters work the way they always have, and Effect is still plain Effect.

## Installation

```bash
npm install effect-nestjs
```

`effect` and the NestJS packages are peer dependencies, so npm installs `effect` for you if your project doesn't have it yet. You need Node.js 22.12 or newer, NestJS 12 and Effect 4. Like NestJS 12 and Effect 4, the package is ESM only.

## A first endpoint

We'll build `GET /users/:id` from scratch. It reads users from a service and returns 404 when the user doesn't exist.

### Describe the service

This part is just Effect and has nothing to do with this package. `Users` is a service with one method. `UserNotFound` is the error it can fail with.

```ts
import { Context, Data, Effect, Layer } from 'effect';

export interface User {
  readonly id: string;
  readonly name: string;
}

export class UserNotFound extends Data.TaggedError('UserNotFound')<{ readonly id: string }> {}

export class Users extends Context.Service<
  Users,
  { readonly findById: (id: string) => Effect.Effect<User, UserNotFound> }
>()('app/Users') {}

export const UsersLive = Layer.succeed(Users, {
  findById: (id) =>
    id === '1' ? Effect.succeed({ id, name: 'Ada' }) : Effect.fail(new UserNotFound({ id })),
});
```

### Give the layer to Nest

```ts
import { Module } from '@nestjs/common';
import { EffectModule } from 'effect-nestjs';

@Module({
  imports: [EffectModule.forRoot({ layer: UsersLive })],
  controllers: [UsersController],
})
export class AppModule {}
```

`forRoot` builds the layer once, while the application starts. If building it fails (say the layer opens a database connection and the database is down), the app won't start, and you get an `EffectRuntimeInitError` with the full cause. On shutdown, everything the layer acquired is released.

The layer has to be complete. If `UsersLive` itself needed a `Database` service that no layer provides, `forRoot` would not compile.

### Write the controller

```ts
import { Get, NotFoundException, Param } from '@nestjs/common';
import { EffectController, MapError } from 'effect-nestjs';

@EffectController('users')
@MapError(UserNotFound, NotFoundException)
export class UsersController {
  @Get(':id')
  *findOne(@Param('id') id: string) {
    const users = yield* Users;
    return yield* users.findById(id);
  }
}
```

`@EffectController('users')` replaces `@Controller('users')`. `findOne` is a generator: it gets the `Users` service with `yield*`, then the user. `@Param` works exactly as before.

### Try it

```bash
$ curl localhost:3000/users/1
{"id":"1","name":"Ada"}

$ curl localhost:3000/users/2
{"message":"Not Found","statusCode":404}
```

The second request failed with `UserNotFound`, and `@MapError` turned that into a `NotFoundException`. Notice that the response doesn't say which id was missing. Unless you ask for it, nothing from your error is sent to the client.

## Example project

[`examples/todo-api`](https://github.com/c4nzin/effect-nestjs/tree/main/examples/todo-api) is a complete to-do API: create, list, update and delete, with validation, error mapping, a scoped layer, a service shared between Nest and Effect, the compile-time service check, and end-to-end tests. Run it with `pnpm example` from the repository root.

## In depth

### Handlers

Any handler in an `@EffectController` can:

- return an `Effect`,
- be a generator method (`*findOne()`) and use `yield*`,
- be `async` and return an `Effect`,
- return something ordinary: a value, a `Promise`, an `Observable`.

The last kind is passed through untouched, so you can move a controller over one method at a time.

If you'd rather keep `@Controller`, add `@UseEffect()` to the class, or only to the methods that need it:

```ts
@Controller('reports')
export class ReportsController {
  @Get('daily')
  @UseEffect()
  daily() {
    return buildDailyReport;
  }
}
```

### Validating input with Schema

Use `@EffectBody`, `@EffectQuery` and `@EffectParam` instead of `@Body`, `@Query` and `@Param` to decode what comes in with an Effect `Schema`:

```ts
import { Schema } from 'effect';

const CreateUser = Schema.Struct({
  name: Schema.String,
  age: Schema.FiniteFromString,
});

@EffectController('users')
export class UsersController {
  @Post()
  *create(@EffectBody(CreateUser) body: typeof CreateUser.Type) {
    const users = yield* Users;
    return yield* users.create(body);
  }

  @Get(':id')
  *findOne(@EffectParam('id', Schema.FiniteFromString) id: number) { ... }

  @Get()
  *list(@EffectQuery('page', Schema.FiniteFromString) page: number) { ... }
}
```

Your handler gets the decoded value, after the schema's transformations: `age` above arrives as a number, not a string. Without a name, `@EffectQuery(Paging)` and `@EffectParam(Params)` decode the whole query or parameter object.

When the input doesn't match, the handler isn't called and the client gets a 400 that lists every problem:

```bash
$ curl -X POST localhost:3000/users -H 'content-type: application/json' -d '{"name": 1, "age": "old"}'
{"statusCode":400,"message":"Validation failed","issues":[{"path":["name"],"message":"Expected string"},{"path":["age"],"message":"Expected a finite number"}]}
```

One thing to watch for: `Schema.NumberFromString` turns text that isn't a number into `NaN` instead of failing. To reject it, use `Schema.FiniteFromString` as above.

These decorators are ordinary Nest pipes underneath (`EffectSchemaPipe`), so they work in plain `@Controller` classes as well, and you can pass `new EffectSchemaPipe(schema)` anywhere Nest accepts a pipe.

### Turning failures into responses

`@MapError` takes the error to match and what to answer with. You can match an error class (checked with `instanceof`) or a `_tag` string. You can answer with an exception class, a status code, or a function that builds the exception yourself:

```ts
@MapError(UserNotFound, NotFoundException)
@MapError('EmailTaken', HttpStatus.CONFLICT)
@MapError(RateLimited, (error) => new HttpException(`Try again in ${error.seconds}s`, 429))
```

Use the function form when the client should see something from the error, like the message above. With a class or a status code, the response only carries the standard text (`"Not Found"`, `"Conflict"`).

When a handler fails, the mappings are tried in this order, and the first match wins:

1. `@MapError` on the method
2. `@MapError` on the controller
3. the `errors` you passed to `forRoot`
4. the built-in mapping from `TimeoutError` to 408

Errors that are used across the whole app belong in `forRoot`, so you don't repeat them on every controller:

```ts
EffectModule.forRoot({
  layer: AppLive,
  errors: [mapError(UserNotFound, NotFoundException), mapError(DatabaseError, 503)],
});
```

An error that doesn't match any mapping is rethrown exactly as it is, so your own exception filters can catch it:

```ts
@Catch(PaymentDeclined)
export class PaymentDeclinedFilter implements ExceptionFilter {
  catch(error: PaymentDeclined, host: ArgumentsHost) {
    host.switchToHttp().getResponse().status(402).json({ reason: error.reason });
  }
}
```

If nothing catches it, Nest answers 500 as usual. Defects (`Effect.die`, a thrown exception, a bug) also become a 500, and their message stays on the server.

### Retries and timeouts

```ts
@Get(':id')
@Retry({ times: 3, delay: '100 millis', backoff: 'exponential', on: [DatabaseError] })
@Timeout('2 seconds')
*findOne(@Param('id') id: string) { ... }
```

`@Retry` calls `Effect.retry`. Only failures are retried, never defects. Options:

| Option     | What it does                                                    |
| ---------- | --------------------------------------------------------------- |
| `times`    | How many retries after the first attempt. `@Retry(3)` is short for `{ times: 3 }`. |
| `delay`    | Wait between attempts, for example `'100 millis'`.              |
| `backoff`  | `'fixed'` (default) or `'exponential'`.                         |
| `on`       | Retry only these errors (classes or `_tag` strings).            |
| `while`    | Retry only while this function returns `true`.                  |
| `schedule` | Any Effect `Schedule`, if the options above aren't enough.      |

Without `on` or `while`, every failure is retried, a `UserNotFound` included. That's usually not what you want, so it's worth limiting retries to errors that are actually temporary.

Each retry calls the handler again, so a generator starts over from the top. Nest resolves the arguments again from the same request, which means your pipes run once per attempt. Keep them free of side effects, which pipes usually are anyway.

`@Timeout` calls `Effect.timeout`. It limits the whole call, retries included. When time runs out the client gets a 408. If you'd prefer something else, map it: `@MapError('TimeoutError', HttpStatus.GATEWAY_TIMEOUT)`.

Invalid options, such as `@Retry(-1)`, are caught when the app starts, not on the first request.

### Tracing and your own operators

`@Span()` runs the handler inside `Effect.withSpan`. The name defaults to `ControllerName.methodName`, or you can choose one: `@Span('users.find')`, `@Span({ name: 'users.find', attributes: { team: 'core' } })`. Spans go to whatever tracer you provide in your layer, for example through `@effect/opentelemetry`.

For anything the decorators don't cover, `@EffectPipe` gives you the handler's effect and uses whatever you return instead:

```ts
@Get(':id')
@EffectPipe<User, DatabaseError>((self) =>
  Effect.catchTag(self, 'DatabaseError', () => Effect.succeed(cachedUser)),
)
*findOne(@Param('id') id: string) { ... }
```

The type parameters tell TypeScript what the effect produces and how it fails, so `catchTag` and similar operators are fully typed. Pipes on a method run inside the pipes on its controller.

### Reading the request

Two services are available inside every handler, with nothing to set up:

```ts
@Get('me')
@UseGuards(AuthGuard)
*me() {
  const request = yield* HttpRequest;
  const context = yield* NestContext;

  const user = context.switchToHttp().getRequest().user;
  yield* Effect.logInfo('profile viewed', { trace: request.header('x-trace-id') });
  return user;
}
```

`HttpRequest` has `method`, `url`, `headers`, `params`, `query`, `body`, `ip` and `raw` (the underlying request object). `header(name)` doesn't care about case.

`NestContext` is Nest's own `ExecutionContext`. Use it to reach anything guards or middleware put on the request, like `user` above.

Getting them from inside the effect means a function deep in your code can read the request without it being passed down as an argument.

### When the client goes away

If the client closes the connection before the response is ready, the handler's fiber is interrupted. Finalizers run, `Effect.tryPromise` calls receive an aborted signal, pending retries are dropped and sleeps end. You don't have to do anything for this to happen.

This is the part that's hardest to get with promises, and it's what keeps abandoned requests from piling up on a busy server.

### Logs

Effect's log functions write to the Nest logger, with the levels mapped as you'd expect (`logInfo` to `log`, `logWarning` to `warn`, `logError` to `error`, and so on). When you log a `Cause`, the full, readable cause is printed too. If you'd rather keep Effect's own logger, pass `logger: false` to `forRoot`.

### Sharing services between Nest and Effect

Most apps already have Nest services, and you won't want to rewrite them all at once. The bridge works both ways.

#### A Nest class as an Effect service

```ts
@EffectService(Users)
export class MongoUsers {
  constructor(private readonly mongo: MongoService) {}

  findById(id: string) {
    return Effect.tryPromise({
      try: () => this.mongo.users.findOne({ id }),
      catch: (cause) => new DatabaseError({ cause }),
    });
  }
}

@Module({
  providers: [MongoService, MongoUsers],
  controllers: [UsersController],
})
export class UsersModule {}
```

`MongoUsers` is an ordinary Nest provider: you list it in `providers`, and Nest creates it and injects `MongoService`. Because of `@EffectService(Users)`, that same instance is what `yield* Users` returns in your handlers. If `MongoUsers` doesn't match the shape of `Users`, for example because a method is missing, the code won't compile.

#### An Effect service in a Nest class

Going the other way, to use something from your layer inside a regular Nest provider:

```ts
@Module({
  imports: [EffectModule.forFeature([Clock])],
  providers: [InvoiceService],
})
export class BillingModule {}

@Injectable()
export class InvoiceService {
  constructor(@InjectEffect(Clock) private readonly clock: Clock['Service']) {}
}
```

#### When something is wired wrong

Mistakes here stop the app at startup with a message that says what to fix, so they don't turn up later as a confusing 500. That happens when:

- a service you inject isn't provided by the layer,
- the same service is provided twice (by the layer and an `@EffectService`, or by one class listed in two modules),
- an `@EffectService` depends on a request-scoped provider. Effect services live for the whole app, so for per-request data use `HttpRequest` instead.

You can use `@EffectService` services in constructors, in `onModuleInit` hooks of any module, and in requests. A constructor that runs an effect needing an `@EffectService` must inject that class, the same way it would inject anything else it depends on. That's what tells Nest to create it first.

### Checking services at compile time

By default, TypeScript doesn't check that the services your handlers use are actually provided. You can turn that check on by telling the package what your layer provides. Do it once, next to your layer:

```ts
import type { Layer } from 'effect';

export const AppLive = Layer.mergeAll(UsersLive, BillingLive);

declare module 'effect-nestjs' {
  interface Register {
    services: Layer.Success<typeof AppLive>;
  }
}
```

From then on, every `@EffectController` is checked. A handler that uses a service the layer doesn't provide is a compile error that names the handler and the missing service:

```
Type '() => Effect<number, never, Billing>' is not assignable to type
'MissingEffectServices<"total", Billing>'.
```

`HttpRequest` and `NestContext` always count as provided, because the package supplies them itself. Services registered with `@EffectService` are not part of your layer's type, so add them to the union yourself: `services: Layer.Success<typeof AppLive> | Users`.

You can also check one controller against a list you write out, without registering anything globally:

```ts
@EffectController<Users | Clock>('users')
```

If you don't register and don't pass a type, nothing is checked, which is how the package behaved before.

### Running effects outside controllers

For jobs, event handlers, or anything else that isn't a controller, inject `EffectRuntime`:

```ts
@Injectable()
export class NightlySync {
  constructor(private readonly runtime: EffectRuntime) {}

  @Cron('0 3 * * *')
  run() {
    return this.runtime.runPromise(syncUsers);
  }
}
```

It runs effects with the same layer and services as your handlers. Besides `runPromise` there's `runPromiseExit`, if you want the `Exit` instead of a rejected promise; both accept an `AbortSignal`. And there's `runCallback`, which takes an `onExit` callback and returns a function that interrupts the effect.

## Testing

Your app takes its layer from `forRoot`, so to replace a real dependency in a test, give the test module a different layer:

```ts
const UsersTest = Layer.succeed(Users, {
  findById: (id) => Effect.succeed({ id, name: 'Test User' }),
});

const moduleRef = await Test.createTestingModule({
  imports: [EffectModule.forRoot({ layer: UsersTest })],
  controllers: [UsersController],
}).compile();
```

For a service implemented with `@EffectService`, use Nest's usual `overrideProvider(MongoUsers)`.

## Things to know

- **The compile-time service check is opt-in.** Without `Register` or a type on `@EffectController`, a handler that uses a missing service fails at runtime with a "service not found" defect and a 500. See [Checking services at compile time](#checking-services-at-compile-time).
- **Missing `@MapError` mappings aren't caught by the compiler either.** An error you forgot to map goes to Nest's exception handling, which is a 500 unless you have a filter for it.
- **Built for HTTP.** Cancellation and `HttpRequest` only exist for HTTP requests. Microservice and WebSocket handlers are not tested yet.

## Versions and compatibility

Every import of `effect`, `@nestjs/*` and `rxjs` lives in one folder, `src/adapters`, and a lint rule keeps it that way. When NestJS 13 or Effect 5 comes out, supporting it means changing that folder. Your code only uses this package's own decorators and types, so it doesn't need to change.

CI runs the tests against the lowest supported versions and the current ones. Once a week it also runs them against the latest releases and Effect's snapshot builds, so breaking changes show up before they reach you. Supported version ranges are only widened after the tests pass on the new version.

## License

MIT
