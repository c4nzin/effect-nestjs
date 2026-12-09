import { Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';

@Injectable()
class Dependency {
  readonly value = 42;
}

@Injectable()
class Consumer {
  constructor(readonly dependency: Dependency) {}
}

@Module({ providers: [Dependency, Consumer] })
class ToolchainModule {}

describe('toolchain', () => {
  it('emits decorator metadata so Nest can inject by type', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ToolchainModule] }).compile();

    expect(moduleRef.get(Consumer).dependency.value).toBe(42);
  });
});
