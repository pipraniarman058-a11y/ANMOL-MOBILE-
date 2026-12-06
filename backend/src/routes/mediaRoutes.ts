import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Media } from '../models/Media';
import { AppError } from '../utils/errors';

const router = Router();

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Media not found', 404, 'MEDIA_NOT_FOUND');
    }

    const media = await Media.findById(id).lean();
    if (!media) {
      throw new AppError('Media not found', 404, 'MEDIA_NOT_FOUND');
    }

    res.setHeader('Content-Type', media.contentType || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', `"${id}"`);

    const rawBuffer = Buffer.isBuffer(media.data)
      ? media.data
      : Buffer.from((media.data as { buffer?: Buffer })?.buffer || media.data);
    res.send(rawBuffer);
  } catch (err) {
    next(err);
  }
});

export default router;
