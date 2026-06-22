import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  UseInterceptors,
  UploadedFile,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiConsumes,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';
import { UserService } from './user.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePrivacyDto } from './dto/update-privacy.dto';
import { OwnProfileDto, PublicProfileDto, AvatarUploadResponseDto } from './dto/user-response.dto';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';

@ApiTags('Users')
@ApiBearerAuth('access-token')
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  // ─── GET /users/me ────────────────────────────────────────────────────────
  @Get('me')
  @ApiOperation({ summary: 'Get own full profile' })
  @ApiResponse({ status: 200, type: OwnProfileDto })
  async getMyProfile(@CurrentUser() user: JwtPayload) {
    const data = await this.userService.getMyProfile(user.sub);
    return { success: true, data };
  }

  // ─── PATCH /users/me ──────────────────────────────────────────────────────
  @Patch('me')
  @ApiOperation({ summary: 'Update display name and bio' })
  @ApiResponse({ status: 200, type: OwnProfileDto })
  async updateProfile(@CurrentUser() user: JwtPayload, @Body() dto: UpdateProfileDto) {
    const data = await this.userService.updateProfile(user.sub, dto);
    return { success: true, data };
  }

  // ─── PATCH /users/me/privacy ──────────────────────────────────────────────
  @Patch('me/privacy')
  @ApiOperation({ summary: 'Update privacy settings (last seen, profile photo, read receipts…)' })
  @ApiResponse({ status: 200, type: OwnProfileDto })
  async updatePrivacy(@CurrentUser() user: JwtPayload, @Body() dto: UpdatePrivacyDto) {
    const data = await this.userService.updatePrivacy(user.sub, dto);
    return { success: true, data };
  }

  // ─── POST /users/me/avatar ────────────────────────────────────────────────
  @Post('me/avatar')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('avatar', { storage: undefined })) // memory storage
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Avatar image (JPEG / PNG / WebP, max 5 MB)',
    schema: {
      type: 'object',
      properties: { avatar: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Upload or replace profile photo (resized to 512×512 JPEG)' })
  @ApiResponse({ status: 200, type: AvatarUploadResponseDto })
  async uploadAvatar(
    @CurrentUser() user: JwtPayload,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 }),
          new FileTypeValidator({ fileType: /^image\/(jpeg|png|webp)$/ }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    const data = await this.userService.uploadAvatar(user.sub, file);
    return { success: true, data };
  }

  // ─── DELETE /users/me/avatar ──────────────────────────────────────────────
  @Delete('me/avatar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove profile photo' })
  @ApiResponse({ status: 200 })
  async deleteAvatar(@CurrentUser() user: JwtPayload) {
    await this.userService.deleteAvatar(user.sub);
    return { success: true, data: { message: 'Avatar removed' } };
  }

  // ─── GET /users/:id ───────────────────────────────────────────────────────
  @Get(':id')
  @ApiOperation({ summary: "Get another user's public profile (privacy rules applied)" })
  @ApiParam({ name: 'id', description: 'Target user MongoDB ObjectId' })
  @ApiResponse({ status: 200, type: PublicProfileDto })
  @ApiResponse({ status: 404, description: 'User not found' })
  async getUserById(@CurrentUser() requester: JwtPayload, @Param('id') targetId: string) {
    const data = await this.userService.getUserById(requester.sub, targetId);
    return { success: true, data };
  }

  // ─── DELETE /users/me ─────────────────────────────────────────────────────
  @Delete('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Permanently delete account (soft delete — data anonymised)' })
  @ApiResponse({ status: 200 })
  async deleteAccount(@CurrentUser() user: JwtPayload) {
    await this.userService.deleteAccount(user.sub);
    return { success: true, data: { message: 'Account deleted' } };
  }
}
