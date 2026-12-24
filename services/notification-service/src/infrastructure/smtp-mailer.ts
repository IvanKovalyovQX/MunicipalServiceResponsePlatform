import { createTransport } from 'nodemailer';
import type { Mailer } from '../application/ports.ts';

export interface SmtpOptions {
  readonly url: string;
  readonly from: string;
  readonly timeoutMs?: number;
}

export class SmtpMailer implements Mailer {
  readonly #transport;
  readonly #from: string;
  readonly #domain: string;

  constructor({ url, from, timeoutMs = 10_000 }: SmtpOptions) {
    this.#transport = createTransport({
      url,
      connectionTimeout: timeoutMs,
      greetingTimeout: timeoutMs,
      socketTimeout: timeoutMs,
      dnsTimeout: timeoutMs,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    this.#from = from;
    this.#domain = /@([^\s>]+)/.exec(from)?.[1] ?? 'localhost';
  }

  async send({ id, to, subject, text, html }: Parameters<Mailer['send']>[0]): Promise<void> {
    await this.#transport.sendMail({
      from: this.#from,
      // As an object the value is one address and is never parsed as a list.
      to: { name: '', address: to },
      subject,
      text,
      html,
      // The same for every attempt, so that mail systems can recognise a second copy.
      messageId: `<${id}@${this.#domain}>`,
      headers: { 'Auto-Submitted': 'auto-generated' },
    });
  }
}
