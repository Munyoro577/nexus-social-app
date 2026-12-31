// NEXUS API — Media routes
import { json, errorResponse, requireAuth, generateId } from '../lib/utils.js';

export async function handleMedia(request, ctx) {
  const path = ctx.url.pathname;
  const method = ctx.method;
  if (path.startsWith('/api/media/') && method === 'GET') return getMediaObject(ctx, path);
  if (path === '/api/media' && method === 'GET') return listMedia(ctx);
  if (path === '/api/media' && method === 'POST') return uploadMedia(ctx);
  return errorResponse(404, 'NOT_FOUND', 'Media route not found');
}

async function getMediaObject(ctx, path) {
  if (!ctx.env.MEDIA_BUCKET) {
    return errorResponse(503, 'R2_NOT_CONFIGURED', 'Media storage is not configured');
  }
  const key = decodeURIComponent(path.slice('/api/media/'.length));
  const object = await ctx.env.MEDIA_BUCKET.get(key);
  if (!object) return errorResponse(404, 'NOT_FOUND', 'Media not found');
  const headers = new Headers();
  const contentType = object.httpMetadata?.contentType;
  if (contentType) headers.set('Content-Type', contentType);
  for (const header of ['etag', 'content-length']) {
    const value = object[header];
    if (value) headers.set(header, value);
  }
  return new Response(object.body, { headers });
}

async function listMedia(ctx) {
  const type = ctx.url.searchParams.get('type') || 'image';
  const result = await ctx.db.prepare('SELECT * FROM media WHERE type = ? ORDER BY created_at DESC LIMIT 50').bind(type).all();
  return json({ media: result.results || [] });
}

async function uploadMedia(ctx) {
  const auth = await requireAuth(ctx);
  if (auth.error) return auth.error;
  if (!ctx.env.MEDIA_BUCKET) {
    return errorResponse(503, 'R2_NOT_CONFIGURED', 'Media storage is not configured');
  }

  const form = await ctx.request.formData();
  const file = form.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') {
    return errorResponse(400, 'MISSING_FILE', 'A file upload is required');
  }
  if (file.size > 10 * 1024 * 1024) {
    return errorResponse(413, 'FILE_TOO_LARGE', 'Files must be 10 MB or smaller');
  }

  const id = generateId();
  const originalName = file.name || 'upload';
  const extension = originalName.includes('.') ? originalName.split('.').pop().toLowerCase() : 'bin';
  const key = `users/${auth.userId}/${id}.${extension}`;
  await ctx.env.MEDIA_BUCKET.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type || 'application/octet-stream' },
  });

  const type = (file.type || '').startsWith('image/') ? 'image' : (file.type || '').startsWith('video/') ? 'video' : 'file';
  const publicUrl = ctx.env.MEDIA_PUBLIC_URL
    ? `${ctx.env.MEDIA_PUBLIC_URL.replace(/\/$/, '')}/${key}`
    : `/api/media/${key}`;
  await ctx.db.prepare(
    'INSERT INTO media (id, uploader_id, type, url, title) VALUES (?, ?, ?, ?, ?)'
  ).bind(id, auth.userId, type, publicUrl, originalName).run();

  return json({ id, url: publicUrl, type, title: originalName }, 201);
}
