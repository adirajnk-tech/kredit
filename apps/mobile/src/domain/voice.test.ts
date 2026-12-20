import { describe, expect, it } from 'vitest';
import { categoryFrom, parseIntent } from './voice';

describe('voice intents', () => {
  it('puts safety first', () => {
    expect(parseIntent('Help! Emergency')).toEqual({ kind: 'sos' });
    expect(parseIntent('bachao')).toEqual({ kind: 'sos' });
  });

  it('understands hiring in English, Hinglish and Hindi', () => {
    expect(parseIntent('I need a plumber')).toEqual({ kind: 'post_job', category: 'plumber' });
    expect(parseIntent('electrician chahiye')).toEqual({
      kind: 'post_job',
      category: 'electrician',
    });
    expect(parseIntent('मुझे प्लंबर चाहिए')).toEqual({ kind: 'post_job', category: 'plumber' });
    expect(parseIntent('I need someone')).toEqual({ kind: 'post_job', category: null });
  });

  it('opens community features', () => {
    expect(parseIntent('Mujhe Mapusa jaana hai')).toEqual({ kind: 'open', screen: 'rides' });
    expect(parseIntent('English sikhna hai')).toEqual({ kind: 'open', screen: 'skills' });
    expect(parseIntent('rate a hotel')).toEqual({ kind: 'open', screen: 'places' });
  });

  it('reads Karma and offers', () => {
    expect(parseIntent('What is my Karma?')).toEqual({ kind: 'read_karma' });
    expect(parseIntent('read my offers')).toEqual({ kind: 'read_offers' });
  });

  it('does not match words inside other words', () => {
    expect(categoryFrom('my factory')).toBeNull();
    expect(parseIntent('blah')).toEqual({ kind: 'unknown' });
  });
});
