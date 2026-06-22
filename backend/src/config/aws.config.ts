import { registerAs } from '@nestjs/config';

export default registerAs('aws', () => ({
  region: process.env.AWS_REGION ?? 'us-east-1',
  accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? 'minioadmin',
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? 'minioadmin',
  s3Bucket: process.env.AWS_S3_BUCKET ?? 'whatsup-media',
  s3Endpoint: process.env.AWS_S3_ENDPOINT ?? 'http://localhost:9000',
  cdnBaseUrl: process.env.CDN_BASE_URL ?? 'http://localhost:9000/whatsup-media',
  presignExpiry: 900, // 15 minutes
}));
