import type { FileStorage, UploadTicket } from '../application/uploads.js';

/** Used until storage keys are configured: uploads are refused with a clear message. */
export class DisabledStorage implements FileStorage {
  readonly enabled = false;
  owns() {
    return false;
  }
  async createUpload(): Promise<UploadTicket> {
    throw new Error('Storage is not configured');
  }
}

/**
 * Supabase Storage signed uploads (free tier: 1 GB). The server signs; the app uploads directly,
 * so large files never pass through the API.
 * Docs: https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl
 */
export class SupabaseStorage implements FileStorage {
  readonly enabled = true;
  private readonly base: string;

  constructor(
    supabaseUrl: string,
    private readonly serviceKey: string,
    private readonly bucket: string,
  ) {
    this.base = supabaseUrl.replace(/\/$/, '');
  }

  owns(url: string) {
    return url.startsWith(`${this.base}/storage/v1/object/public/${this.bucket}/`);
  }

  async createUpload(path: string, contentType: string): Promise<UploadTicket> {
    const response = await fetch(
      `${this.base}/storage/v1/object/upload/sign/${this.bucket}/${path}`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.serviceKey}`,
          apikey: this.serviceKey,
          'content-type': 'application/json',
        },
        body: '{}',
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!response.ok) throw new Error(`Supabase sign failed with ${response.status}`);
    const { url } = (await response.json()) as { url: string };
    return {
      uploadUrl: `${this.base}/storage/v1${url}`,
      headers: { 'content-type': contentType },
      publicUrl: `${this.base}/storage/v1/object/public/${this.bucket}/${path}`,
      expiresInSeconds: 7200,
    };
  }
}
