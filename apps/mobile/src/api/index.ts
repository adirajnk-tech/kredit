import Constants from 'expo-constants';
import type { KreditApi } from './client';
import { DemoApi } from './demo/demo-api';
import { HttpApi } from './http-api';
import { tokenStore } from './token-store';

/**
 * Picks the backend. Set EXPO_PUBLIC_API_URL (for example https://kredit-api.onrender.com) to use
 * the real server; without it the app runs in demo mode with sample data, clearly labelled.
 */
const configured: unknown = process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl;
const apiUrl =
  typeof configured === 'string' && /^https?:\/\//.test(configured) ? configured : null;

export const api: KreditApi = apiUrl
  ? new HttpApi(apiUrl.replace(/\/$/, ''), tokenStore)
  : new DemoApi();

export const isDemo = api.mode === 'demo';

export * from './client';
export type * from './types';
