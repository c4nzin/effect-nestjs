import { Schema, SchemaIssue } from '../adapters/effect.js';
import { BadRequestException, type PipeTransform } from '../adapters/nest.js';

export type DecodeSchema<A = unknown> = Schema.Codec<A, unknown, never, unknown>;

export interface ValidationIssue {
  readonly path: ReadonlyArray<PropertyKey>;
  readonly message: string;
}

export interface ValidationErrorBody {
  readonly statusCode: 400;
  readonly message: 'Validation failed';
  readonly issues: ReadonlyArray<ValidationIssue>;
}

const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1();

const toIssues = (issue: SchemaIssue.Issue): ReadonlyArray<ValidationIssue> =>
  formatIssue(issue).issues.map(({ path, message }) => ({
    path: (path ?? []).map((segment) =>
      typeof segment === 'object' && segment !== null ? segment.key : segment,
    ),
    message,
  }));

export class EffectSchemaPipe<A> implements PipeTransform<unknown, A> {
  private readonly decode: (
    input: unknown,
  ) => ReturnType<ReturnType<typeof Schema.decodeUnknownResult>>;

  constructor(schema: DecodeSchema<A>) {
    if (!Schema.isSchema(schema)) {
      throw new TypeError('effect-nestjs: EffectSchemaPipe expects an Effect Schema');
    }
    const decode = Schema.decodeUnknownResult(schema);
    this.decode = (input) => decode(input, { errors: 'all' });
  }

  transform(value: unknown): A {
    const result = this.decode(value);
    if (result._tag === 'Success') return result.success as A;
    const body: ValidationErrorBody = {
      statusCode: 400,
      message: 'Validation failed',
      issues: toIssues(result.failure.issue),
    };
    throw new BadRequestException(body);
  }
}
