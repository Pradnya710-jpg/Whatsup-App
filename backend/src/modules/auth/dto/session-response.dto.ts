import { ApiProperty } from '@nestjs/swagger';
import { DeviceType } from '../schemas/refresh-token.schema';

export class SessionResponseDto {
  @ApiProperty() sessionId!: string;
  @ApiProperty() deviceId!: string;
  @ApiProperty() deviceName!: string;
  @ApiProperty({ enum: DeviceType }) deviceType!: DeviceType;
  @ApiProperty({ nullable: true }) ipAddress!: string | null;
  @ApiProperty() lastUsedAt!: Date;
  @ApiProperty() createdAt!: Date;
  @ApiProperty({ description: 'True if this is the calling device session' })
  isCurrent!: boolean;
}

export class TokenPairResponseDto {
  @ApiProperty() accessToken!: string;
  @ApiProperty() refreshToken!: string;
  @ApiProperty({ description: 'Access token TTL in seconds', example: 900 })
  expiresIn!: number;
}

export class VerifyOtpResponseDto extends TokenPairResponseDto {
  @ApiProperty({ description: 'True if the user was just registered for the first time' })
  isNewUser!: boolean;

  @ApiProperty()
  user!: {
    id: string;
    phoneNumber: string;
    name: string | null;
    isProfileComplete: boolean;
  };
}
