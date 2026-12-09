export class EffectServiceNotFoundError extends Error {
  override readonly name = 'EffectServiceNotFoundError';

  constructor(key: string) {
    super(
      `effect-nestjs: no Effect service "${key}" is available. Provide it in the layer passed to ` +
        "EffectModule.forRoot, or list a class decorated with @EffectService in a module's providers.",
    );
  }
}

export class EffectServiceConflictError extends Error {
  override readonly name = 'EffectServiceConflictError';

  constructor(key: string) {
    super(
      `effect-nestjs: the Effect service "${key}" is provided more than once. ` +
        'Keep a single implementation in either the EffectModule layer or one @EffectService class.',
    );
  }
}

export class InvalidEffectFeatureError extends Error {
  override readonly name = 'InvalidEffectFeatureError';

  constructor(entry: unknown) {
    super(
      `effect-nestjs: EffectModule.forFeature expects Effect service keys, got ${String(entry)}. ` +
        "Classes decorated with @EffectService are registered automatically: list them in a module's providers.",
    );
  }
}

export class RequestScopedEffectServiceError extends Error {
  override readonly name = 'RequestScopedEffectServiceError';

  constructor(key: string) {
    super(
      `effect-nestjs: the @EffectService for "${key}" depends on request-scoped providers. ` +
        'Effect services are application singletons; read per-request data from the HttpRequest service instead.',
    );
  }
}
