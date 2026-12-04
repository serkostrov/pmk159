import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp, signIn } from './helpers.js';

describe('Health и авторизация (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health открыт и видит БД и папку файлов', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ status: 'ok', db: true, storage: true });
  });

  it('без входа закрыто', () => {
    return request(app.getHttpServer()).get('/api/auth/me').expect(401);
  });

  it('неверный пароль — 401 с понятным текстом', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'nobody@test.ru', password: 'wrong' })
      .expect(401);
    expect(res.body.message).toBe('Неверная почта или пароль');
  });

  it('валидация тела запроса — 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'a' })
      .expect(400);
    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('вход, /me и выход', async () => {
    const { agent, user } = await signIn(app);
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body).toEqual({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: 'admin',
      mustChangePassword: false,
    });

    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);
  });

  it('смена пароля выкидывает другие устройства', async () => {
    const { agent, user } = await signIn(app);
    const other = request.agent(app.getHttpServer());
    await other
      .post('/api/auth/login')
      .send({ email: user.email, password: 'test-password-1' })
      .expect(200);

    await agent
      .post('/api/auth/password')
      .send({ current: 'wrong', next: 'new-password-1' })
      .expect(400);
    await agent
      .post('/api/auth/password')
      .send({ current: 'test-password-1', next: 'new-password-1' })
      .expect(204);
    await agent.get('/api/auth/me').expect(200);
    await other.get('/api/auth/me').expect(401);
  });
});
