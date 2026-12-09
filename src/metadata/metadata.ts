export const ERROR_MAPPINGS = Symbol.for('effect-nestjs:error-mappings');
export const RETRY = Symbol.for('effect-nestjs:retry');
export const TIMEOUT = Symbol.for('effect-nestjs:timeout');
export const SPAN = Symbol.for('effect-nestjs:span');
export const PIPES = Symbol.for('effect-nestjs:pipes');

type Target = object;

const targetOf = (target: Target, descriptor?: PropertyDescriptor): Target =>
  descriptor?.value !== undefined ? (descriptor.value as Target) : target;

export const setMetadata =
  <T>(key: symbol, value: T) =>
  (target: Target, _key?: string | symbol, descriptor?: PropertyDescriptor): void => {
    Reflect.defineMetadata(key, value, targetOf(target, descriptor));
  };

export const prependMetadata =
  <T>(key: symbol, item: T) =>
  (target: Target, _key?: string | symbol, descriptor?: PropertyDescriptor): void => {
    const owner = targetOf(target, descriptor);
    const existing = (Reflect.getOwnMetadata(key, owner) as ReadonlyArray<T> | undefined) ?? [];
    Reflect.defineMetadata(key, [item, ...existing], owner);
  };

export const readMetadata = <T>(key: symbol, owner: Target): T | undefined =>
  Reflect.getOwnMetadata(key, owner) as T | undefined;
