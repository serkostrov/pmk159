/**
 * Пользователи и роли (этап 10). Покрывает требования из плана:
 *  - роль «пользователь» видит список, но запись → 403;
 *  - администратор создаёт другого администратора;
 *  - нельзя удалить себя и последнего админа;
 *  - удалённый не входит, его сессия сразу перестаёт работать, восстановленный входит;
 *  - mustChangePassword пускает только к смене пароля;
 *  - смена почты требует пароль;
 *  - в журнале появляются записи без паролей.
 */
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { createTestApp, signIn } from './helpers.js';

describe('пользователи и роли', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  it('полный сценарий пользователей и ролей', async () => {
    ({ app, prisma } = await createTestApp());
    try {
      const admin = await signIn(app, 'admin');

      // Роль «пользователь»: видит список, но запись — 403
      const userAgent = await signIn(app, 'user');
      const listAsUser = await userAgent.agent.get('/api/users/page').expect(200);
      expect(Array.isArray(listAsUser.body.items)).toBe(true);
      const createAsUser = await userAgent.agent.post('/api/users').send({
        email: 'nope@test.ru',
        fullName: 'Нет прав',
        role: 'user',
        password: 'password-1',
      });
      expect(createAsUser.status).toBe(403);

      // Нельзя удалить самого себя
      await admin.agent.delete(`/api/users/${admin.user.id}`).expect(409);

      // Сценарий «остались без администратора»: остальных админов (из других тестов и seed)
      // убираем напрямую в БД — список может быть длиннее одной страницы
      await prisma.user.updateMany({
        where: { role: 'admin', deletedAt: null, NOT: { id: admin.user.id } },
        data: { deletedAt: new Date(), isActive: false },
      });
      // Теперь мы — единственный активный админ: снять с себя роль нельзя
      await admin.agent
        .patch(`/api/users/${admin.user.id}`)
        .send({ email: admin.user.email, fullName: admin.user.fullName, role: 'user' })
        .expect(409);

      // Создаём второго админа через первого
      const secondEmail = `admin2-${Date.now()}@test.ru`;
      const second = await admin.agent
        .post('/api/users')
        .send({
          email: secondEmail,
          fullName: 'Второй админ',
          role: 'admin',
          password: 'password-123',
        })
        .expect(201);
      expect(second.body.role).toBe('admin');

      // Админов двое: второй может удалить первого? Нет — проверим, что понизить первого можно,
      // пока есть второй, и вернём роль обратно
      const secondAgent = request.agent(app.getHttpServer());
      await prisma.user.update({
        where: { id: second.body.id },
        data: { mustChangePassword: false },
      });
      await secondAgent
        .post('/api/auth/login')
        .send({ email: secondEmail, password: 'password-123' })
        .expect(200);
      // Удалить последнего админа нельзя: удаляем первого вторым, затем второй — последний
      await secondAgent.delete(`/api/users/${admin.user.id}`).expect(204);
      await admin.agent.get('/api/auth/me').expect(401);
      await secondAgent.delete(`/api/users/${second.body.id}`).expect(409); // себя — нельзя
      await secondAgent.post(`/api/users/${admin.user.id}/restore`).expect(204);
      await admin.agent
        .post('/api/auth/login')
        .send({ email: admin.user.email, password: 'test-password-1' })
        .expect(200);
      // Удалим второго админа — останется первый — норма.
      await admin.agent.delete(`/api/users/${second.body.id}`).expect(204);
      // Единственного админа понизить нельзя
      await admin.agent
        .patch(`/api/users/${admin.user.id}`)
        .send({ email: admin.user.email, fullName: admin.user.fullName, role: 'user' })
        .expect(409);

      // Создаём обычного пользователя
      const username = `ivan-${Date.now()}@test.ru`;
      const created = await admin.agent
        .post('/api/users')
        .send({ email: username, fullName: 'Иван Иванов', role: 'user', password: 'password-123' })
        .expect(201);
      expect(created.body.role).toBe('user');

      // Вход с временным паролем: пускает к /me и к смене пароля, остальное — 403
      const iv = request.agent(app.getHttpServer());
      await iv
        .post('/api/auth/login')
        .send({ email: username, password: 'password-123' })
        .expect(200);
      // /me доступен
      const me = await iv.get('/api/auth/me').expect(200);
      expect(me.body.fullName).toBe('Иван Иванов');
      // попытка прочитать список — 403 с кодом PASSWORD_CHANGE_REQUIRED
      const blocked = await iv.get('/api/organizations').expect(403);
      expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
      // смена пароля
      await iv
        .post('/api/auth/password')
        .send({ current: 'password-123', next: 'new-password-1' })
        .expect(204);
      // теперь доступ открыт
      await iv.get('/api/organizations').expect(200);

      // Смена почты требует пароль
      const newMail = `newmail-${Date.now()}@test.ru`;
      await admin.agent
        .post('/api/auth/email')
        .send({ email: newMail, current: 'wrong' })
        .expect(400);
      await admin.agent
        .post('/api/auth/email')
        .send({ email: newMail, current: 'test-password-1' })
        .expect(204);
      // Старая почта больше не входит, новая — входит; в журнале есть запись
      const oldMail = admin.user.email;
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: oldMail, password: 'test-password-1' })
        .expect(401);
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: newMail, password: 'test-password-1' })
        .expect(200);
      expect(
        await prisma.auditLog.count({
          where: { action: 'auth.email_change', userId: admin.user.id },
        }),
      ).toBe(1);
      admin.user.email = newMail;

      // В журнале есть записи, и в изменениях нет паролей
      const audit = await admin.agent.get('/api/audit/page').expect(200);
      const texts = JSON.stringify(audit.body.items);
      expect(texts).not.toContain('password-123');
      expect(texts).not.toContain('new-password-1');
      expect(audit.body.items.length).toBeGreaterThan(0);

      // Восстановление удалённого: удалим польззователя и восстановим
      await admin.agent.delete(`/api/users/${created.body.id}`).expect(204);
      await admin.agent.post(`/api/users/${created.body.id}/restore`).expect(204);

      // Удалённый пользователь не входит: создадим ещё одного и удалим
      const delEmail = `del-${Date.now()}@test.ru`;
      const delUser = await admin.agent
        .post('/api/users')
        .send({ email: delEmail, fullName: 'Удаляемый', role: 'user', password: 'password-123' })
        .expect(201);
      const deadAgent = request.agent(app.getHttpServer());
      await deadAgent
        .post('/api/auth/login')
        .send({ email: delEmail, password: 'password-123' })
        .expect(200);
      await admin.agent.delete(`/api/users/${delUser.body.id}`).expect(204);
      // Следующий запрос — вход
      await deadAgent.get('/api/auth/me').expect(401);
      await deadAgent.get('/api/organizations').expect(401);
      // И войти удалённый не может даже с верным паролем
      await deadAgent
        .post('/api/auth/login')
        .send({ email: delEmail, password: 'password-123' })
        .expect(401);
      // Восстановленный снова входит
      await admin.agent.post(`/api/users/${delUser.body.id}/restore`).expect(204);
      await deadAgent
        .post('/api/auth/login')
        .send({ email: delEmail, password: 'password-123' })
        .expect(200);

      // Журнал: одна запись на действие (интерцептор и сервис не пишут дважды)
      const creates = await prisma.auditLog.count({
        where: { action: 'user.create', entityId: delUser.body.id },
      });
      expect(creates).toBe(1);
      const deletes = await prisma.auditLog.findMany({
        where: { action: 'user.delete', entityId: delUser.body.id },
      });
      expect(deletes).toHaveLength(1);
      expect(deletes[0]?.userId).toBe(admin.user.id);
      expect(deletes[0]?.summary).toContain('Удаляемый');

      // Неудачный вход и блокировка видны в журнале
      const failed = await prisma.auditLog.findFirst({
        where: { action: 'auth.login_failed', userId: delUser.body.id },
      });
      expect(failed?.summary).toContain(delEmail);
      const locker = await signIn(app, 'user');
      const knock = request.agent(app.getHttpServer());
      for (let i = 0; i < 11; i++) {
        const res = await knock
          .post('/api/auth/login')
          .send({ email: locker.user.email, password: 'wrong-password' });
        if (res.status === 429) break;
      }
      expect(
        await prisma.auditLog.count({ where: { action: 'auth.locked', userId: locker.user.id } }),
      ).toBe(1);

      // Выход подписан именем, хотя маршрут публичный
      await locker.agent.post('/api/auth/logout').expect(204);
      const logout = await prisma.auditLog.findFirst({
        where: { action: 'auth.logout', userId: locker.user.id },
      });
      expect(logout?.userName).toBe(locker.user.fullName);

      // Фильтр периода — по дням в поясе заказчика: сегодня есть записи, завтра — нет
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(
        new Date(),
      );
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      const todayPage = await admin.agent.get('/api/audit/page').query({ from: today, to: today });
      expect(todayPage.body.total).toBeGreaterThan(0);
      const future = await admin.agent
        .get('/api/audit/page')
        .query({ from: tomorrow > today ? tomorrow : `${Number(today.slice(0, 4)) + 1}-01-01` });
      expect(future.body.total).toBe(0);

      // Ни пароли, ни хеши в журнал не попадают
      const all = JSON.stringify(await prisma.auditLog.findMany());
      for (const secret of ['password-123', 'new-password-1', 'test-password-1', 'scrypt$']) {
        expect(all).not.toContain(secret);
      }
    } finally {
      await app.close();
    }
  });
});
