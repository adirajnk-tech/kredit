import type { Actor, AppContext } from '../../../application/context.js';
import { BusinessRuleError, ValidationError } from '../../../shared/domain/errors.js';
import { newId } from '../../../shared/security/crypto.js';

export interface UploadTicket {
  /** PUT the file bytes here with the given headers. */
  uploadUrl: string;
  headers: Record<string, string>;
  /** Where the file can be read after upload; send this URL back to the API. */
  publicUrl: string;
  expiresInSeconds: number;
}

/** Object storage port. The pilot adapter is Supabase Storage; any S3-compatible store fits. */
export interface FileStorage {
  readonly enabled: boolean;
  /** True when a URL points into this storage (so clients cannot submit arbitrary links). */
  owns(url: string): boolean;
  createUpload(path: string, contentType: string): Promise<UploadTicket>;
}

export const UPLOAD_POLICY = {
  contentTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  purposes: ['task_photo', 'profile_photo', 'verification'] as const,
};

export type UploadPurpose = (typeof UPLOAD_POLICY.purposes)[number];

export async function requestUpload(
  ctx: AppContext,
  actor: Actor,
  input: { purpose: UploadPurpose; contentType: string },
) {
  if (!ctx.storage.enabled) {
    throw new BusinessRuleError(
      'uploads_disabled',
      'Photo uploads are not configured on this server yet',
    );
  }
  if (!(UPLOAD_POLICY.contentTypes as readonly string[]).includes(input.contentType)) {
    throw new ValidationError('Upload a JPEG, PNG or WebP image', { field: 'contentType' });
  }
  const ext = input.contentType.split('/')[1];
  const path = `${input.purpose}/${actor.userId}/${newId()}.${ext}`;
  return ctx.storage.createUpload(path, input.contentType);
}

/** Validates client-submitted file URLs: only files in our own storage are accepted. */
export function assertOwnedUrls(ctx: AppContext, urls: string[]) {
  const foreign = urls.filter((u) => !ctx.storage.owns(u));
  if (foreign.length)
    throw new ValidationError('Photos must be uploaded through KREDIT', { field: 'photoUrls' });
}
