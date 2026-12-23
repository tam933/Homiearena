import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';

function ensureUploadsDir() {
  try {
    fs.mkdirSync(env.uploadsDir, { recursive: true });
  } catch (err) {
    console.warn(`[Upload] Could not create uploads dir (${env.uploadsDir}): ${err.message}`);
  }
}

ensureUploadsDir();

const MIME_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadsDir();
    cb(null, env.uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = MIME_EXTENSIONS[file.mimetype] || '.jpg';
    cb(null, `arena-${crypto.randomUUID()}${ext}`);
  },
});

export const uploadImage = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!MIME_EXTENSIONS[file.mimetype]) {
      return cb(new Error('Only JPEG, PNG, and WebP images are allowed.'));
    }
    return cb(null, true);
  },
});

export function removeUploadedFile(publicUrl) {
  if (!publicUrl || typeof publicUrl !== 'string' || !publicUrl.startsWith('/uploads/')) return;
  const safeName = path.basename(publicUrl);
  const fullPath = path.join(env.uploadsDir, safeName);
  if (fullPath.startsWith(env.uploadsDir) && fs.existsSync(fullPath)) {
    fs.unlink(fullPath, () => {});
  }
}
