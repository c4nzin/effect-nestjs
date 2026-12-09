export class EffectRuntimeInitError extends Error {
  override readonly name = 'EffectRuntimeInitError';

  constructor(details: string, options?: ErrorOptions) {
    super(
      `effect-nestjs could not build the Effect layer passed to EffectModule:\n${details}`,
      options,
    );
  }
}
