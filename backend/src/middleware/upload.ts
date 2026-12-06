import multer from 'multer';
import path from 'path';
import { AppError } from '../utils/errors';

const storage = multer.memoryStorage();

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/gif',
]);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.heic', '.heif', '.gif']);

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB
    files: 12,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mimeOk = ALLOWED_MIME_TYPES.has((file.mimetype || '').toLowerCase());
    const octetWithValidExt =
      file.mimetype === 'application/octet-stream' && ALLOWED_EXTENSIONS.has(ext);
    if (!mimeOk && !octetWithValidExt && !ALLOWED_EXTENSIONS.has(ext)) {
      cb(
        new AppError(
          'Only JPEG, PNG, WebP, AVIF, or HEIC images are allowed',
          400,
          'INVALID_FILE_TYPE'
        )
      );
      return;
    }
    cb(null, true);
  },
});
