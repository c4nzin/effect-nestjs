import { Inject, Injectable, type OnModuleInit } from '../adapters/nest.js';
import { EffectRuntime } from '../runtime/effect-runtime.js';

@Injectable()
export class EffectServiceExplorer implements OnModuleInit {
  constructor(@Inject(EffectRuntime) private readonly runtime: EffectRuntime) {}

  onModuleInit(): void {
    this.runtime.settleServices();
  }
}
