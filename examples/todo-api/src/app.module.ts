import { HttpStatus, Module } from '@nestjs/common';
import { EffectModule, mapError } from 'effect-nestjs';
import { AppLive } from './app.layer.js';
import { DuplicateTitle } from './todos/todo.js';
import { TodosModule } from './todos/todos.module.js';

@Module({
  imports: [
    EffectModule.forRoot({
      layer: AppLive,
      errors: [mapError(DuplicateTitle, HttpStatus.CONFLICT)],
    }),
    TodosModule,
  ],
})
export class AppModule {}
