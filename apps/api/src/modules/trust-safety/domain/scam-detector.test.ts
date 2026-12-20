import { describe, expect, it } from 'vitest';
import { assessMessage } from './scam-detector.js';

describe('scam detector', () => {
  it.each([
    'Pay ₹500 registration fee first then I will give you the job',
    'Please send 200 advance for the gate pass',
    'pehle paise bhejo phir kaam milega',
    'Deposit 1000 for uniform',
    'paise jama karo',
  ])('flags payment requests: %s', (text) => {
    const result = assessMessage(text);
    expect(result.signals).toContain('payment_request');
    expect(result.warning).toMatch(/never asks you to pay/);
  });

  it.each(['Send me the OTP you got', 'code bhejo jaldi', 'tell me your UPI PIN'])(
    'flags OTP requests: %s',
    (text) => {
      expect(assessMessage(text).signals).toContain('otp_request');
    },
  );

  it('spots links, UPI IDs and phone numbers', () => {
    expect(assessMessage('check www.free-jobs.in').signals).toEqual(['link']);
    expect(assessMessage('my id is ramesh.k@okhdfc').signals).toEqual(['upi_id']);
    expect(assessMessage('call 98765 43210').signals).toEqual(['phone_number']);
  });

  it('leaves normal job talk alone', () => {
    for (const text of [
      'I will reach at 10 am, the gate is near the church',
      'Please bring a ladder for the ceiling fan',
      'Kaam ho gaya, dhanyavaad',
      'The tap is leaking in the second bathroom',
    ]) {
      expect(assessMessage(text)).toEqual({ signals: [], warning: null });
    }
  });

  it('allows asking for the KREDIT start code once a job is running', () => {
    expect(assessMessage('please share the code', { jobCodeContext: true }).signals).toEqual([]);
    expect(assessMessage('send me the OTP', { jobCodeContext: true }).signals).toContain(
      'otp_request',
    );
  });
});
