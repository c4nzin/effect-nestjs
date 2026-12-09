import { inspect } from 'node:util';
import { Cause, Layer, Logger, type LogLevel } from '../adapters/effect.js';
import { Logger as NestLogger } from '../adapters/nest.js';

type NestLogMethod = 'fatal' | 'error' | 'warn' | 'log' | 'debug' | 'verbose';

const LEVELS: Readonly<Record<LogLevel.LogLevel, NestLogMethod | undefined>> = {
  All: 'verbose',
  Fatal: 'fatal',
  Error: 'error',
  Warn: 'warn',
  Info: 'log',
  Debug: 'debug',
  Trace: 'verbose',
  None: undefined,
};

const DEFAULT_CONTEXT = 'Effect';

const render = (part: unknown): string => (typeof part === 'string' ? part : inspect(part));

const renderMessage = (message: unknown): string =>
  Array.isArray(message) ? message.map(render).join(' ') : render(message);

export const makeNestLogger = (logger: NestLogger = new NestLogger(DEFAULT_CONTEXT)) =>
  Logger.make<unknown, void>(({ message, logLevel, cause }) => {
    const method = LEVELS[logLevel];
    if (method === undefined) return;
    const text = renderMessage(message);
    if (cause.reasons.length > 0) {
      logger[method](text, Cause.pretty(cause));
    } else {
      logger[method](text);
    }
  });

export const nestLoggerLayer = (): Layer.Layer<never> => Logger.layer([makeNestLogger()]);
