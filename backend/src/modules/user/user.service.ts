import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { User, UserDocument, AccountStatus } from '../auth/schemas/user.schema';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePrivacyDto } from './dto/update-privacy.dto';
import { OwnProfileDto, PublicProfileDto } from './dto/user-response.dto';

const AVATAR_SIZE = 512;
const AVATAR_QUALITY = 85;
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

@Injectable()
export class UserService {
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly cdnBaseUrl: string;

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly config: ConfigService,
    @InjectPinoLogger(UserService.name) private readonly logger: PinoLogger,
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
      forcePathStyle: true, // Required for MinIO path-style bucket access
    });
  }

  // ─── GET OWN PROFILE ─────────────────────────────────────────────────────

  async getMyProfile(userId: string): Promise<OwnProfileDto> {
    const user = await this.findActiveUser(userId);
    return this.toOwnProfile(user);
  }

  // ─── UPDATE PROFILE ───────────────────────────────────────────────────────

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<OwnProfileDto> {
    const user = await this.findActiveUser(userId);

    if (dto.name !== undefined) user.name = dto.name;
    if (dto.bio !== undefined) user.bio = dto.bio;

    await user.save();
    this.logger.info({ userId }, 'Profile updated');
    return this.toOwnProfile(user);
  }

  // ─── UPDATE PRIVACY SETTINGS ─────────────────────────────────────────────

  async updatePrivacy(userId: string, dto: UpdatePrivacyDto): Promise<OwnProfileDto> {
    const user = await this.findActiveUser(userId);
    const current = user.privacySettings ?? {};

    user.privacySettings = {
      lastSeen: dto.lastSeen ?? current.lastSeen ?? 'contacts',
      profilePhoto: dto.profilePhoto ?? current.profilePhoto ?? 'everyone',
      about: dto.about ?? current.about ?? 'everyone',
      status: current.status ?? 'contacts',
      readReceipts: dto.readReceipts ?? current.readReceipts ?? true,
      groupAddPermission: dto.groupAddPermission ?? current.groupAddPermission ?? 'everyone',
    };

    await user.save();
    return this.toOwnProfile(user);
  }

  // ─── UPLOAD AVATAR ────────────────────────────────────────────────────────

  async uploadAvatar(
    userId: string,
    file: Express.Multer.File,
  ): Promise<{ avatarUrl: string }> {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      throw new BadRequestException('Avatar must be a JPEG, PNG, or WebP image');
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new BadRequestException('Avatar must be under 5 MB');
    }

    const user = await this.findActiveUser(userId);

    // Resize and convert to JPEG using sharp
    const processed = await sharp(file.buffer)
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover', position: 'center' })
      .jpeg({ quality: AVATAR_QUALITY })
      .toBuffer();

    const key = `avatars/${userId}.jpg`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: processed,
        ContentType: 'image/jpeg',
        CacheControl: 'public, max-age=31536000',
      }),
    );

    // Cache-bust by appending timestamp so CDN serves the new image
    const avatarUrl = `${this.cdnBaseUrl}/${key}?v=${Date.now()}`;

    user.avatarUrl = avatarUrl;
    user.avatarKey = key;
    await user.save();

    this.logger.info({ userId, key }, 'Avatar uploaded');
    return { avatarUrl };
  }

  // ─── DELETE AVATAR ────────────────────────────────────────────────────────

  async deleteAvatar(userId: string): Promise<void> {
    const user = await this.findActiveUser(userId);

    if (!user.avatarKey) {
      throw new BadRequestException('No avatar to delete');
    }

    await this.s3.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: user.avatarKey }),
    );

    user.avatarUrl = null as unknown as string;
    user.avatarKey = null as unknown as string;
    await user.save();

    this.logger.info({ userId }, 'Avatar deleted');
  }

  // ─── GET PUBLIC PROFILE ───────────────────────────────────────────────────

  async getUserById(requesterId: string, targetId: string): Promise<PublicProfileDto> {
    if (requesterId === targetId) {
      const own = await this.getMyProfile(requesterId);
      return {
        id: own.id,
        name: own.name,
        bio: own.bio,
        avatarUrl: own.avatarUrl,
        isOnline: own.isOnline,
        lastSeen: own.lastSeen,
      };
    }

    const user = await this.userModel
      .findOne({ _id: targetId, accountStatus: AccountStatus.ACTIVE })
      .select('name bio avatarUrl isOnline lastSeen privacySettings')
      .exec();

    if (!user) throw new NotFoundException('User not found');

    const priv = user.privacySettings;

    return {
      id: targetId,
      name: user.name ?? null,
      bio: priv?.about === 'nobody' ? null : (user.bio ?? null),
      avatarUrl: priv?.profilePhoto === 'nobody' ? null : (user.avatarUrl ?? null),
      isOnline: priv?.lastSeen === 'nobody' ? false : user.isOnline,
      lastSeen: priv?.lastSeen === 'nobody' ? null : (user.lastSeen ?? null),
    };
  }

  // ─── DELETE ACCOUNT ───────────────────────────────────────────────────────

  async deleteAccount(userId: string): Promise<void> {
    const user = await this.findActiveUser(userId);

    user.accountStatus = AccountStatus.DELETED;
    user.deletedAt = new Date();
    user.phoneNumber = `deleted_${userId}_${user.phoneNumber}`;
    await user.save();

    this.logger.info({ userId }, 'Account soft-deleted');
  }

  // ─── HELPERS ──────────────────────────────────────────────────────────────

  private async findActiveUser(userId: string): Promise<UserDocument> {
    const user = await this.userModel
      .findOne({ _id: userId, accountStatus: AccountStatus.ACTIVE })
      .exec();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private toOwnProfile(user: UserDocument): OwnProfileDto {
    const priv = user.privacySettings ?? {};
    return {
      id: (user._id as { toString(): string }).toString(),
      phoneNumber: user.phoneNumber,
      countryCode: user.countryCode,
      name: user.name ?? null,
      bio: user.bio ?? null,
      avatarUrl: user.avatarUrl ?? null,
      isOnline: user.isOnline,
      lastSeen: user.lastSeen ?? null,
      isProfileComplete: Boolean(user.name),
      accountStatus: user.accountStatus,
      privacySettings: {
        lastSeen: priv.lastSeen ?? 'contacts',
        profilePhoto: priv.profilePhoto ?? 'everyone',
        about: priv.about ?? 'everyone',
        readReceipts: priv.readReceipts ?? true,
        groupAddPermission: priv.groupAddPermission ?? 'everyone',
      },
      createdAt: (user as unknown as { createdAt: Date }).createdAt,
    };
  }
}
