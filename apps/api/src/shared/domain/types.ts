/** Shared vocabulary used by several modules. */

/** App roles. Admin rights are not an app role; they belong to separate admin portal accounts. */
export const ROLES = ['customer', 'worker', 'leader'] as const;
export type Role = (typeof ROLES)[number];

export const LANGUAGES = ['en', 'hi', 'kok', 'mr'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Money is always integer paise (1 INR = 100 paise) to avoid floating point errors. */
export type Paise = number;

export const inrToPaise = (inr: number): Paise => Math.round(inr * 100);

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
