import { v2 as cloudinary } from 'cloudinary';
import { env, hasCloudinary } from '../config/env.js';
import { httpError } from '../middleware/errors.js';

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true
  });
}

export async function uploadImage(buffer, { folder, privateFile = false }) {
  if (!hasCloudinary) throw httpError(503, 'Image storage is not configured. Set the Cloudinary environment variables.');
  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder: `rental-marketplace/${folder}`,
      resource_type: 'image',
      type: privateFile ? 'authenticated' : 'upload',
      access_mode: privateFile ? 'authenticated' : 'public',
      transformation: [{ width: 1800, height: 1800, crop: 'limit', quality: 'auto', fetch_format: 'auto' }]
    }, (error, response) => error ? reject(error) : resolve(response));
    stream.end(buffer);
  });
  const signedUrl = privateFile
    ? cloudinary.url(result.public_id, { secure: true, type: 'authenticated', sign_url: true, resource_type: 'image' })
    : result.secure_url;
  return { url: signedUrl, publicId: result.public_id };
}
