import { Body, Param, Query } from '../adapters/nest.js';
import { type DecodeSchema, EffectSchemaPipe } from './effect-schema.pipe.js';

export function EffectBody<A>(schema: DecodeSchema<A>): ParameterDecorator {
  return Body(new EffectSchemaPipe(schema));
}

export function EffectQuery<A>(schema: DecodeSchema<A>): ParameterDecorator;
export function EffectQuery<A>(name: string, schema: DecodeSchema<A>): ParameterDecorator;
export function EffectQuery<A>(
  nameOrSchema: string | DecodeSchema<A>,
  schema?: DecodeSchema<A>,
): ParameterDecorator {
  if (typeof nameOrSchema === 'string') {
    return Query(nameOrSchema, new EffectSchemaPipe(requireSchema(schema)));
  }
  return Query(new EffectSchemaPipe(nameOrSchema));
}

export function EffectParam<A>(schema: DecodeSchema<A>): ParameterDecorator;
export function EffectParam<A>(name: string, schema: DecodeSchema<A>): ParameterDecorator;
export function EffectParam<A>(
  nameOrSchema: string | DecodeSchema<A>,
  schema?: DecodeSchema<A>,
): ParameterDecorator {
  if (typeof nameOrSchema === 'string') {
    return Param(nameOrSchema, new EffectSchemaPipe(requireSchema(schema)));
  }
  return Param(new EffectSchemaPipe(nameOrSchema));
}

const requireSchema = <A>(schema: DecodeSchema<A> | undefined): DecodeSchema<A> => {
  if (schema === undefined) {
    throw new TypeError('effect-nestjs: pass an Effect Schema after the parameter name');
  }
  return schema;
};
