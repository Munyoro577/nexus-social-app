// NEXUS API — Media routes
import { json, errorResponse, requireAuth, generateId } from '../lib/utils.js';

const MAX_D1_MEDIA_BYTES = 1024 * 1024;
const D1_MEDIA_TYPES = new Set([
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
]);

export async function handleMedia(request, ctx) {
  const path = ctx.url.pathname;
  const method = ctx.method;
  if (path.startsWith('/api/media/') && method === 'GET') return getMediaObject(ctx, path);
  if (path === '/api/media' && method === 'GET') return listMedia(ctx);
  if (path === '/api/media' && method === 'POST') return uploadMedia(ctx);
  return errorResponse(404, 'NOT_FOUND', 'Media route not found');
}

async function getMediaObject(ctx, path) {
  const key = decodeURIComponent(path.slice('/api/media/'.length));
  if (ctx.env.MEDIA_BUCKET) {
    const object = await ctx.env.MEDIA_BUCKET.get(key);
    if (object) {
      const headers = new Headers({ 'X-Content-Type-Options': 'nosniff' });
      const contentType = object.httpMetadata?.contentType;
      if (contentType) headers.set('Content-Type', contentType);
      for (const header of ['etag', 'content-length']) {
        const value = object[header];
        if (value) headers.set(header, value);
      }
      return new Response(object.body, { headers });
    }
  }

  const media = await ctx.db.prepare(
    'SELECT content, content_type FROM media_files WHERE media_id = ?'
  ).bind(key).first();
  if (!media) return errorResponse(404, 'NOT_FOUND', 'Media not found');
  return new Response(media.content, {
    headers: {
      'Content-Type': media.content_type,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function listMedia(ctx) {
  const type = ctx.url.searchParams.get('type') || 'image';
  const result = await ctx.db.prepare('SELECT * FROM media WHERE type = ? ORDER BY created_at DESC LIMIT 50').bind(type).all();
  return json({ media: result.results || [] });
}

async function uploadMedia(ctx) {
  const auth = await requireAuth(ctx);
  if (auth.error) return auth.error;

  const form = await ctx.request.formData();
  const file = form.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') {
    return errorResponse(400, 'MISSING_FILE', 'A file upload is required');
  }
  const contentType = file.type || 'application/octet-stream';
  const type = contentType.startsWith('image/') ? 'image' : contentType.startsWith('video/') ? 'video' : 'file';

  const id = generateId();
  const originalName = file.name || 'upload';
  let publicUrl;

  if (ctx.env.MEDIA_BUCKET) {
    if (file.size > 10 * 1024 * 1024) {
      return errorResponse(413, 'FILE_TOO_LARGE', 'Files must be 10 MB or smaller');
    }
    const extension = originalName.includes('.') ? originalName.split('.').pop().toLowerCase() : 'bin';
    const key = `users/${auth.userId}/${id}.${extension}`;
    await ctx.env.MEDIA_BUCKET.put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType },
    });
    publicUrl = ctx.env.MEDIA_PUBLIC_URL
      ? `${ctx.env.MEDIA_PUBLIC_URL.replace(/\/$/, '')}/${key}`
      : `/api/media/${key}`;
    await ctx.db.prepare(
      'INSERT INTO media (id, uploader_id, type, url, title) VALUES (?, ?, ?, ?, ?)'
    ).bind(id, auth.userId, type, publicUrl, originalName).run();
  } else {
    if (file.size > MAX_D1_MEDIA_BYTES) {
      return errorResponse(413, 'FILE_TOO_LARGE', 'D1-backed uploads must be 1 MB or smaller');
    }
    if (!D1_MEDIA_TYPES.has(contentType)) {
      return errorResponse(415, 'UNSUPPORTED_MEDIA_TYPE', 'Use a PNG, JPEG, GIF, WebP, MP4, or WebM file');
    }
    publicUrl = `/api/media/${id}`;
    const content = new Uint8Array(await file.arrayBuffer());
    await ctx.db.batch([
      ctx.db.prepare(
        'INSERT INTO media (id, uploader_id, type, url, title) VALUES (?, ?, ?, ?, ?)'
      ).bind(id, auth.userId, type, publicUrl, originalName),
      ctx.db.prepare(
        'INSERT INTO media_files (media_id, content, content_type) VALUES (?, ?, ?)'
      ).bind(id, content, contentType),
    ]);
  }

  return json({ id, url: publicUrl, type, title: originalName }, 201);
}
