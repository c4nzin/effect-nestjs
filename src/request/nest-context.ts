import { Context } from '../adapters/effect.js';
import type { ExecutionContext } from '../adapters/nest.js';

export class NestContext extends Context.Service<NestContext, ExecutionContext>()(
  'effect-nestjs/NestContext',
) {}
