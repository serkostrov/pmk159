import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { Env } from '../config/env.js';

export type Mail = { to: string; subject: string; text: string; html?: string };

/**
 * Письма через SMTP (пока одно — ссылка «Забыли пароль?»). Без SMTP_HOST письма не уходят:
 * в разработке текст пишется в лог, на сервере — только предупреждение, без ссылки.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;

  constructor(config: ConfigService<Env, true>) {
    const host = config.get('SMTP_HOST', { infer: true });
    const user = config.get('SMTP_USER', { infer: true });
    this.from = config.get('MAIL_FROM', { infer: true }) || 'АИД <no-reply@localhost>';
    this.transport = host
      ? createTransport({
          host,
          port: config.get('SMTP_PORT', { infer: true }),
          secure: config.get('SMTP_SECURE', { infer: true }),
          auth: user ? { user, pass: config.get('SMTP_PASS', { infer: true }) } : undefined,
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 20_000,
        })
      : null;
  }

  get configured() {
    return this.transport !== null;
  }

  async send(mail: Mail): Promise<void> {
    if (!this.transport) {
      if (process.env.NODE_ENV === 'production') {
        this.logger.warn(`SMTP не настроен — письмо «${mail.subject}» не отправлено`);
      } else {
        this.logger.warn(`SMTP не настроен, письмо в лог. Кому: ${mail.to}\n${mail.text}`);
      }
      return;
    }
    await this.transport.sendMail({ from: this.from, ...mail });
  }
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
