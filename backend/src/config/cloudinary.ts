import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { env, isCloudinaryConfigured } from './env';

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

  // Local fallback for dev environments without Cloudinary keys
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  await fs.mkdir(uploadsDir, { recursive: true });
  const ext = path.extname(originalName).toLowerCase() || '.jpg';
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
  const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
  const filePath = path.join(uploadsDir, fileName);
  await fs.writeFile(filePath, buffer);

  return {
    url: `/uploads/${fileName}`,
    publicId: `local:${fileName}`,
  };
}

export async function deleteUploadedImage(publicId: string): Promise<void> {
  if (!publicId) return;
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
