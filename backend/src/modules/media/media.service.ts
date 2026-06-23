import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { randomUUID } from 'crypto';

const ALLOWED_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;  // 10 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;  // 50 MB

const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

export interface UploadResult {
  url: string;
  key: string;
  mimeType: string;
  size: number;
}

@Injectable()
export class MediaService {
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly cdnBaseUrl: string;

  constructor(
    private readonly config: ConfigService,
    @InjectPinoLogger(MediaService.name) private readonly logger: PinoLogger,
  ) {
    this.bucket = config.get<string>('aws.s3Bucket', 'whatsup-media');
    this.cdnBaseUrl = config.get<string>('aws.cdnBaseUrl', 'http://localhost:9002/whatsup-media');

    this.s3 = new S3Client({
      region: config.get<string>('aws.region', 'us-east-1'),
      credentials: {
        accessKeyId: config.get<string>('aws.accessKeyId', 'minioadmin'),
        secretAccessKey: config.get<string>('aws.secretAccessKey', 'minioadmin'),
      },
      endpoint: config.get<string>('aws.s3Endpoint', 'http://localhost:9002'),
      forcePathStyle: true,
    });
  }

  async uploadMedia(file: Express.Multer.File, userId: string): Promise<UploadResult> {
    const isImage = ALLOWED_IMAGE.includes(file.mimetype);
    const isVideo = ALLOWED_VIDEO.includes(file.mimetype);

    if (!isImage && !isVideo) {
      throw new BadRequestException(
        `Unsupported file type "${file.mimetype}". Allowed: JPEG, PNG, WebP, GIF, MP4, WebM.`,
      );
    }

    const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      throw new BadRequestException(
        `File too large. Maximum is ${maxBytes / (1024 * 1024)} MB for ${isVideo ? 'videos' : 'images'}.`,
      );
    }

    const ext = EXT_MAP[file.mimetype] ?? 'bin';
    const key = `chat-media/${userId}/${randomUUID()}.${ext}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        CacheControl: 'public, max-age=31536000',
      }),
    );

    const url = `${this.cdnBaseUrl}/${key}`;
    this.logger.info({ userId, key, size: file.size, mimeType: file.mimetype }, 'Media uploaded');

    return { url, key, mimeType: file.mimetype, size: file.size };
  }
}
