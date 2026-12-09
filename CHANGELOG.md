# Changelog

## 0.1.0

First release. Supports NestJS 12 and Effect 4.

- `EffectModule.forRoot` / `forRootAsync`: builds the Effect layer once at startup, fails fast when it cannot be built, releases scoped resources on shutdown, and rejects incomplete layers at compile time.
- `@EffectController` / `@UseEffect`: handlers may return an `Effect` or be generator methods using `yield*`.
- `@MapError`, `mapError` and `forRoot({ errors })`: typed failures to HTTP exceptions; unmapped failures reach Nest exception filters untouched.
- `@Retry`, `@Timeout`, `@Span`, `@EffectPipe`: decorators over `Effect.retry`, `Effect.timeout`, `Effect.withSpan` and any Effect operator.
- Interrupts the handler when the client disconnects.
- `HttpRequest` and `NestContext` services inside handlers.
- Effect logs routed to the Nest logger (`forRoot({ logger: false })` to opt out).
- `@EffectService`, `@InjectEffect` and `EffectModule.forFeature`: bridge between Nest and Effect dependency injection.
