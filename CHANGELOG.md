# Changelog

## Unreleased

- An example project, [`examples/todo-api`](https://github.com/c4nzin/effect-nestjs/tree/main/examples/todo-api): a complete to-do API with tests, run with `pnpm example`.
- README: a table of contents, and sections for what was missing or only mentioned in passing: `forRootAsync` and the module options, `@Span`, decorators on the controller and the order they apply in, a global `EffectInterceptor`, `makeNestLogger`, the startup error classes, and every `EffectRuntime` method.

## 0.3.0

- Compile-time service checking for `@EffectController`: register your layer's services once with `declare module 'effect-nestjs' { interface Register { services: ... } }`, or pass them per controller as `@EffectController<Users | Clock>()`. Without either, nothing changes.
- Input validation with Effect Schema: `@EffectBody`, `@EffectQuery`, `@EffectParam` and `EffectSchemaPipe`. Invalid input answers 400 with every issue and its path.
- The release workflow skips versions that are already on npm.

## 0.2.1

- README: logo for light and dark themes, npm, CI and license badges.

## 0.2.0

First release. Supports NestJS 12 and Effect 4. (Versions 0.1.x of this package name were used and unpublished by a previous owner in 2025.)

- `EffectModule.forRoot` / `forRootAsync`: builds the Effect layer once at startup, fails fast when it cannot be built, releases scoped resources on shutdown, and rejects incomplete layers at compile time.
- `@EffectController` / `@UseEffect`: handlers may return an `Effect` or be generator methods using `yield*`.
- `@MapError`, `mapError` and `forRoot({ errors })`: typed failures to HTTP exceptions; unmapped failures reach Nest exception filters untouched.
- `@Retry`, `@Timeout`, `@Span`, `@EffectPipe`: decorators over `Effect.retry`, `Effect.timeout`, `Effect.withSpan` and any Effect operator.
- Interrupts the handler when the client disconnects.
- `HttpRequest` and `NestContext` services inside handlers.
- Effect logs routed to the Nest logger (`forRoot({ logger: false })` to opt out).
- `@EffectService`, `@InjectEffect` and `EffectModule.forFeature`: bridge between Nest and Effect dependency injection.
