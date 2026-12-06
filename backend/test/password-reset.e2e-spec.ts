import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { type Mail, MailService } from '../src/common/mail/mail.service.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { createTestApp, signIn } from './helpers.js';

/** Ссылка из текста письма → токен. */
const tokenFrom = (mail: Mail) => {
  const match = mail.text.match(/reset-password\?token=([\w-]+)/);
  if (!match) throw new Error(`В письме нет ссылки:\n${mail.text}`);
  return match[1];
};

describe('«Забыли пароль?»: письмо со ссылкой и новый пароль (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let sent: Mail[];

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    const mail = app.get(MailService);
    vi.spyOn(mail, 'send').mockImplementation(async (letter) => {
      sent.push(letter);
    });
  });

  beforeEach(() => {
    sent = [];
  });

  afterAll(async () => {
    await app.close();
  });

  it('шлёт ссылку, задаёт новый пароль и завершает сеансы', async () => {
    const { agent, user } = await signIn(app, 'user');
    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: true } });
    const http = request(app.getHttpServer());

    await http
      .post('/api/auth/password/forgot')
      .send({ email: user.email.toUpperCase() })
      .expect(204);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(user.email);
    expect(sent[0].subject).toBe('АИД: восстановление пароля');
    const token = tokenFrom(sent[0]);

    await http.post('/api/auth/password/reset').send({ token, password: 'short' }).expect(400);
    await http
      .post('/api/auth/password/reset')
      .send({ token, password: 'new-password-42' })
      .expect(204);

    // Ссылка одноразовая, старый сеанс закрыт, старый пароль не подходит
    await http
      .post('/api/auth/password/reset')
      .send({ token, password: 'another-password-42' })
      .expect(400);
    await agent.get('/api/auth/me').expect(401);
    await http
      .post('/api/auth/login')
      .send({ email: user.email, password: 'test-password-1' })
      .expect(401);
    const login = await http
      .post('/api/auth/login')
      .send({ email: user.email, password: 'new-password-42' })
      .expect(200);
    expect(login.body.mustChangePassword).toBe(false);

    const log = await prisma.auditLog.findMany({
      where: { userId: user.id, action: { startsWith: 'auth.password_reset' } },
      orderBy: { createdAt: 'asc' },
    });
    expect(log.map((row) => row.action)).toEqual([
      'auth.password_reset_request',
      'auth.password_reset',
    ]);
  });

  it('на неизвестную почту отвечает так же, но письмо не шлёт', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/password/forgot')
      .send({ email: 'nobody-here@test.ru' })
      .expect(204);
    expect(sent).toHaveLength(0);
  });

  it('новая ссылка гасит прежнюю, просроченная не работает', async () => {
    const { user } = await signIn(app, 'user');
    const http = request(app.getHttpServer());
    await http.post('/api/auth/password/forgot').send({ email: user.email }).expect(204);
    await http.post('/api/auth/password/forgot').send({ email: user.email }).expect(204);
    const [first, second] = sent.map(tokenFrom);

    await http
      .post('/api/auth/password/reset')
      .send({ token: first, password: 'new-password-42' })
      .expect(400);

    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await http
      .post('/api/auth/password/reset')
      .send({ token: second, password: 'new-password-42' })
      .expect(400);
    expect(expired.body.message).toContain('устарела');
  });

  it('удалённому пользователю письмо не уходит', async () => {
    const { user } = await signIn(app, 'user');
    await prisma.user.update({
      where: { id: user.id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await request(app.getHttpServer())
      .post('/api/auth/password/forgot')
      .send({ email: user.email })
      .expect(204);
    expect(sent).toHaveLength(0);
  });
});
