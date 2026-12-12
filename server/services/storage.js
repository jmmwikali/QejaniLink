'use strict';
/**
 * Storage abstraction. Providers:
 *   local    - writes to ./uploads (development only; ephemeral/unavailable on Vercel)
 *   supabase - Supabase Storage via REST (free tier, public bucket). Service key stays on the server.
 * Add another provider (Cloudinary, S3, ...) by implementing put(buffer, {key, mime}) -> publicUrl.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sizeOf = require('image-size');
const config = require('../config/env');
const { badRequest } = require('../utils/http');

const ALLOWED = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const MIN_DIM = 100;
const MAX_DIM = 6000;
const UPLOAD_DIR = path.join(__dirname, '../../uploads');

const providers = {
  local: {
    publicPrefix: '/uploads/',
    async put(buffer, { key }) {
      const file = path.join(UPLOAD_DIR, key);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, buffer);
      return `/uploads/${key}`;
    },
  },
  supabase: {
    get publicPrefix() { return `${config.storage.supabaseUrl}/storage/v1/object/public/${config.storage.bucket}/`; },
    async put(buffer, { key, mime }) {
      const url = `${config.storage.supabaseUrl}/storage/v1/object/${config.storage.bucket}/${key}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.storage.supabaseServiceKey}`, apikey: config.storage.supabaseServiceKey, 'Content-Type': mime, 'x-upsert': 'false' },
        body: buffer,
      });
      if (!res.ok) { console.error('[storage] supabase upload failed', res.status, await res.text().catch(() => '')); throw new Error('Image storage is unavailable'); }
      return `${config.storage.supabaseUrl}/storage/v1/object/public/${config.storage.bucket}/${key}`;
    },
  },
};
const provider = () => {
  const p = providers[config.storage.provider];
  if (!p) throw new Error(`Unknown STORAGE_PROVIDER "${config.storage.provider}"`);
  return p;
};

/** Validates by file contents (magic bytes), never by client-supplied mimetype/extension. */
function validateImage(buffer) {
  if (!buffer || !buffer.length) throw badRequest('No image received');
  if (buffer.length > config.storage.maxBytes) throw badRequest(`Image is too large (max ${Math.round(config.storage.maxBytes / 1024 / 1024)}MB)`);
  let info;
  try { info = sizeOf(buffer); } catch (_) { throw badRequest('That file is not a valid image'); }
  if (!ALLOWED[info.type]) throw badRequest('Only JPG, PNG or WebP images are allowed');
  if (info.width < MIN_DIM || info.height < MIN_DIM) throw badRequest(`Image must be at least ${MIN_DIM}x${MIN_DIM} pixels`);
  if (info.width > MAX_DIM || info.height > MAX_DIM) throw badRequest(`Image must be at most ${MAX_DIM}x${MAX_DIM} pixels`);
  return { ext: info.type === 'jpg' ? 'jpg' : info.type, mime: ALLOWED[info.type], width: info.width, height: info.height };
}

async function saveImage(buffer, folder = 'misc') {
  const info = validateImage(buffer);
  const key = `${folder}/${crypto.randomUUID()}.${info.ext}`;
  const url = await provider().put(buffer, { key, mime: info.mime });
  return { url, width: info.width, height: info.height };
}

/** Only accept image URLs that were produced by our own storage provider. */
const isOwnUrl = (url) => typeof url === 'string' && url.startsWith(provider().publicPrefix);

module.exports = { saveImage, validateImage, isOwnUrl, UPLOAD_DIR };
