import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EffectService } from 'effect-nestjs';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { Ids, RandomIds } from '../src/todos/ids.js';

@EffectService(Ids)
class SequentialIds {
  private last = 0;
  next() {
    return String(++this.last);
  }
}

describe('todo-api example', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RandomIds)
      .useClass(SequentialIds)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterEach(() => app.close());

  it('creates, reads, updates and deletes a todo', async () => {
    await http()
      .post('/todos')
      .set('x-user', 'ada')
      .send({ title: 'Write the example' })
      .expect(201, { id: '1', title: 'Write the example', createdBy: 'ada', done: false });

    await http().get('/todos/1').expect(200, {
      id: '1',
      title: 'Write the example',
      createdBy: 'ada',
      done: false,
    });

    await http().patch('/todos/1').send({ done: true }).expect(200, {
      id: '1',
      title: 'Write the example',
      createdBy: 'ada',
      done: true,
    });

    await http().delete('/todos/1').expect(204);
    await http().get('/todos/1').expect(404);
  });

  it('filters the list by status', async () => {
    await http().post('/todos').send({ title: 'open one' }).expect(201);
    await http().post('/todos').send({ title: 'done one' }).expect(201);
    await http().patch('/todos/2').send({ done: true }).expect(200);

    const open = await http().get('/todos?status=open').expect(200);
    expect(open.body.map((todo: { title: string }) => todo.title)).toEqual(['open one']);

    const all = await http().get('/todos').expect(200);
    expect(all.body).toHaveLength(2);
  });

  it('names the missing todo in the 404', async () => {
    await http()
      .get('/todos/42')
      .expect(404, { message: 'Todo 42 does not exist', error: 'Not Found', statusCode: 404 });
  });

  it('answers 409 for a duplicate title', async () => {
    await http().post('/todos').send({ title: 'twice' }).expect(201);
    await http().post('/todos').send({ title: 'twice' }).expect(409);
  });

  it('rejects invalid input before the handler runs', async () => {
    const response = await http().post('/todos').send({ title: '' }).expect(400);
    expect(response.body.issues[0].path).toEqual(['title']);

    await http().get('/todos?status=archived').expect(400);
  });
});
