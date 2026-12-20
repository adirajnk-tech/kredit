import { describe, expect, it } from 'vitest';
import { FanOutNotifier, LogNotifier, WhatsAppCloudNotifier } from './notifiers.js';

describe('WhatsApp alerts', () => {
  const config = { token: 't', phoneNumberId: '123', template: 'kredit_alert', language: 'en' };

  it('sends a template only to people who opted in', async () => {
    const calls: { url: string; body: any }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    const wa = new WhatsAppCloudNotifier(
      { phoneIfConsented: async (id) => (id === 'yes' ? '+919822012345' : null) },
      config,
      undefined,
      fakeFetch,
    );
    await wa.notify('no', { title: 'Hi', body: 'There' });
    await wa.notify('yes', { title: 'New job near you', body: 'Accept within 15 minutes' });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toContain('/123/messages');
    expect(calls[0]!.body.to).toBe('919822012345');
    expect(calls[0]!.body.template.components[0].parameters[0].text).toBe('New job near you');
  });

  it('keeps other channels working when one throws', async () => {
    const log = new LogNotifier();
    const broken = { notify: async () => Promise.reject(new Error('down')) };
    await new FanOutNotifier([broken, log]).notify('u', { title: 'a', body: 'b' });
    expect(log.sent).toHaveLength(1);
  });
});
