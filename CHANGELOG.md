# Changelog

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
