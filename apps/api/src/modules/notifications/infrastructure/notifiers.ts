import { and, eq, isNotNull } from 'drizzle-orm';
import type { Db } from '../../../infrastructure/database/client.js';
import { devices } from '../../../infrastructure/database/schema/index.js';
import type { Notification, Notifier } from '../application/ports.js';

interface Logger {
  info(obj: object, msg?: string): void;
  warn(obj: object, msg?: string): void;
}

/** Default when push is not configured: records what would have been sent. */
export class LogNotifier implements Notifier {
  readonly sent: { userId: string; notification: Notification }[] = [];
  constructor(private readonly logger?: Logger) {}

  async notify(userId: string, notification: Notification) {
    this.sent.push({ userId, notification });
    this.logger?.info({ userId, title: notification.title }, 'notification (push not configured)');
  }
}

/**
 * Expo push service (free). Uses the Expo push tokens the app registers at sign-in.
 * Docs: https://docs.expo.dev/push-notifications/sending-notifications/
 */
export class ExpoPushNotifier implements Notifier {
  constructor(
    private readonly db: Db,
    private readonly accessToken: string | undefined,
    private readonly logger?: Logger,
    private readonly endpoint = 'https://exp.host/--/api/v2/push/send',
  ) {}

  async notify(userId: string, notification: Notification) {
    try {
      const rows = await this.db
        .select({ token: devices.pushToken })
        .from(devices)
        .where(and(eq(devices.userId, userId), isNotNull(devices.pushToken)));
      const tokens = rows.map((r) => r.token!).filter((t) => t.startsWith('ExponentPushToken'));
      if (tokens.length === 0) return;
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          ...(this.accessToken ? { authorization: `Bearer ${this.accessToken}` } : {}),
        },
        body: JSON.stringify(
          tokens.map((to) => ({
            to,
            title: notification.title,
            body: notification.body,
            data: notification.data,
            sound: 'default',
          })),
        ),
        signal: AbortSignal.timeout(5_000),
      });
      if (!response.ok) this.logger?.warn({ status: response.status }, 'Expo push failed');
    } catch (error) {
      this.logger?.warn({ err: error }, 'Expo push error');
    }
  }
}

/** Sends to several channels; one failing never stops the others. */
export class FanOutNotifier implements Notifier {
  constructor(private readonly channels: Notifier[]) {}

  async notify(userId: string, notification: Notification) {
    await Promise.allSettled(this.channels.map((c) => c.notify(userId, notification)));
  }
}

/**
 * WhatsApp alerts through Meta's WhatsApp Cloud API, only for people who switched on the
 * `whatsapp` consent. Off unless WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set, because
 * Meta charges per business-initiated template message. The free path is the app's
 * "Share on WhatsApp" buttons (wa.me links), which need no server at all.
 * The template must be approved in WhatsApp Manager with two body variables: title and text.
 */
export class WhatsAppCloudNotifier implements Notifier {
  constructor(
    private readonly lookup: {
      phoneIfConsented(userId: string): Promise<string | null>;
    },
    private readonly config: {
      token: string;
      phoneNumberId: string;
      template: string;
      language: string;
    },
    private readonly logger?: Logger,
    private readonly send: typeof fetch = fetch,
  ) {}

  async notify(userId: string, notification: Notification) {
    try {
      const phone = await this.lookup.phoneIfConsented(userId);
      if (!phone) return;
      const response = await this.send(
        `https://graph.facebook.com/v21.0/${this.config.phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${this.config.token}`,
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: phone.replace('+', ''),
            type: 'template',
            template: {
              name: this.config.template,
              language: { code: this.config.language },
              components: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: notification.title.slice(0, 60) },
                    { type: 'text', text: notification.body.slice(0, 500) },
                  ],
                },
              ],
            },
          }),
          signal: AbortSignal.timeout(5_000),
        },
      );
      if (!response.ok) this.logger?.warn({ status: response.status }, 'WhatsApp send failed');
    } catch (error) {
      this.logger?.warn({ err: error }, 'WhatsApp send error');
    }
  }
}
