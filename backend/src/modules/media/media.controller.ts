import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  Req,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import { MediaService } from './media.service';

interface AuthRequest extends Request {
  user: { sub: string };
}

@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  /**
   * Upload a file (image or video) to S3/MinIO.
   * Returns the CDN URL + metadata so the frontend can attach it to a message.
   *
   * POST /api/v1/media/upload
   * Content-Type: multipart/form-data
   * Body: file (the binary)
   */
  @Post('upload')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB outer guard
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthRequest,
  ) {
    if (!file) throw new BadRequestException('No file provided. Send it as field "file".');

    const result = await this.mediaService.uploadMedia(file, req.user.sub);
    return { success: true, data: result };
  }
}
