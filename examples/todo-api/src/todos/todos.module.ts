import { Module } from '@nestjs/common';
import { RandomIds } from './ids.js';
import { TodosController } from './todos.controller.js';

@Module({
  providers: [RandomIds],
  controllers: [TodosController],
})
export class TodosModule {}
