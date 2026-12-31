import { describe, expect, it, vi } from 'vitest';
import { createSessionToken } from '../src/api/lib/utils.js';
import { handleMedia } from '../src/api/routes/media.js';

const secret = 'media-test-secret';

type BoundStatement = { sql: string; values: unknown[] };

async function createUploadContext(file: File) {
  const token = await createSessionToken('user-1', secret);
  const form = new FormData();
  form.append('file', file);
  const request = new Request('https://nexus.test/api/media', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const batch = vi.fn(async (_statements: BoundStatement[]) => []);
  const prepare = vi.fn((sql: string) => ({
    bind: (...values: unknown[]): BoundStatement => ({ sql, values }),
  }));
  return {
    request,
    batch,
    prepare,
    ctx: {
      request,
      env: { JWT_SECRET: secret },
      db: { batch, prepare },
      url: new URL(request.url),
      method: request.method,
      authToken: token,
    },
  };
}

describe('D1-backed media', () => {
  it('stores a supported upload in D1 and returns a retrievable URL', async () => {
    const content = new Uint8Array([137, 80, 78, 71]);
    const { ctx, batch } = await createUploadContext(new File([content], 'image.png', { type: 'image/png' }));

    const response = await handleMedia(ctx.request, ctx);
    const result = await response.json();

    expect(response.status).toBe(201);
    expect(result.url).toBe(`/api/media/${result.id}`);
    expect(batch).toHaveBeenCalledOnce();
    const statements = batch.mock.calls[0]?.[0];
    expect(statements?.[1]?.sql).toContain('INSERT INTO media_files');
    expect(statements?.[1]?.values[1]).toEqual(content);
  });

  it('serves D1-backed media with its stored content type', async () => {
    const content = new Uint8Array([137, 80, 78, 71]);
    const request = new Request('https://nexus.test/api/media/media-1');
    const ctx = {
      request,
      env: {},
      db: {
        prepare: () => ({
          bind: () => ({
            first: async () => ({ content, content_type: 'image/png' }),
          }),
        }),
      },
      url: new URL(request.url),
      method: request.method,
      authToken: null,
    };

    const response = await handleMedia(request, ctx);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/png');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(content);
  });

  it('rejects uploads that exceed the D1 size limit or use unsafe media types', async () => {
    const large = await createUploadContext(new File([new Uint8Array(1024 * 1024 + 1)], 'large.png', { type: 'image/png' }));
    const tooLarge = await handleMedia(large.request, large.ctx);
    expect(tooLarge.status).toBe(413);

    const unsafe = await createUploadContext(new File(['<svg/>'], 'image.svg', { type: 'image/svg+xml' }));
    const unsupported = await handleMedia(unsafe.request, unsafe.ctx);
    expect(unsupported.status).toBe(415);
    expect(unsafe.batch).not.toHaveBeenCalled();
  });
});
