import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class PrivacySettingsDto {
  @ApiProperty() lastSeen!: string;
  @ApiProperty() profilePhoto!: string;
  @ApiProperty() about!: string;
  @ApiProperty() readReceipts!: boolean;
  @ApiProperty() groupAddPermission!: string;
}

export class OwnProfileDto {
  @ApiProperty() id!: string;
  @ApiProperty() phoneNumber!: string;
  @ApiProperty() countryCode!: string;
  @ApiPropertyOptional() name!: string | null;
  @ApiPropertyOptional() bio!: string | null;
  @ApiPropertyOptional() avatarUrl!: string | null;
  @ApiProperty() isOnline!: boolean;
  @ApiPropertyOptional() lastSeen!: Date | null;
  @ApiProperty() isProfileComplete!: boolean;
  @ApiProperty() accountStatus!: string;
  @ApiProperty() privacySettings!: PrivacySettingsDto;
  @ApiProperty() createdAt!: Date;
}

export class PublicProfileDto {
  @ApiProperty() id!: string;
  @ApiPropertyOptional() name!: string | null;
  @ApiPropertyOptional() bio!: string | null;
  @ApiPropertyOptional() avatarUrl!: string | null;
  @ApiProperty() isOnline!: boolean;
  @ApiPropertyOptional() lastSeen!: Date | null;
}

export class AvatarUploadResponseDto {
  @ApiProperty() avatarUrl!: string;
}
