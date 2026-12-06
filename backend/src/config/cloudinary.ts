import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs/promises';
import path from 'path';
import { env, isCloudinaryConfigured } from './env';
import { Media } from '../models/Media';

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
  });
}

export interface UploadedImage {
  url: string;
  publicId: string;
}

function inferContentType(originalName: string): string {
  const ext = path.extname(originalName || '').toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.avif':
      return 'image/avif';
    case '.gif':
      return 'image/gif';
    case '.heic':
    case '.heif':
      return 'image/heic';
    default:
      return 'image/jpeg';
  }
}

export async function uploadProductImage(
  buffer: Buffer,
  originalName: string,
  folder = 'anmol-mobile/products'
): Promise<UploadedImage> {
  if (isCloudinaryConfigured) {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'image',
          transformation: [
            { width: 1200, height: 1200, crop: 'limit', quality: 'auto:good', fetch_format: 'auto' },
          ],
        },
        (error, result) => {
          if (error || !result) {
            return reject(error || new Error('Cloudinary upload failed'));
          }
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
          });
        }
      );
      uploadStream.end(buffer);
    });
  }

  // Persistent MongoDB storage when Cloudinary credentials are not set,
  // so uploaded photos never vanish across Render restarts or deploys.
  const media = await Media.create({
    filename: path.basename(originalName || 'product.jpg'),
    contentType: inferContentType(originalName),
    size: buffer.length,
    data: buffer,
  });

  return {
    url: `/api/media/${media._id.toString()}`,
    publicId: `media:${media._id.toString()}`,
  };
}

export async function deleteUploadedImage(publicId: string): Promise<void> {
  if (!publicId) return;
  if (publicId.startsWith('media:')) {
    const mediaId = publicId.replace('media:', '');
    await Media.findByIdAndDelete(mediaId).catch(() => undefined);
    return;
  }
  if (publicId.startsWith('local:')) {
    const fileName = publicId.replace('local:', '');
    const filePath = path.resolve(process.cwd(), 'uploads', path.basename(fileName));
    await fs.unlink(filePath).catch(() => undefined);
    return;
  }
  if (isCloudinaryConfigured) {
    await cloudinary.uploader.destroy(publicId).catch(() => undefined);
  }
}
