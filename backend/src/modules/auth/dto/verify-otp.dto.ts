import { IsString, IsNotEmpty, Matches, IsEnum, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { DeviceType } from '../schemas/refresh-token.schema';

export class VerifyOtpDto {
  @ApiProperty({ example: '+919876543210' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+[1-9]\d{6,14}$/, {
    message: 'phoneNumber must be in E.164 format e.g. +919876543210',
  })
  phoneNumber!: string;

  @ApiProperty({ example: '+91' })
  @IsString()
  @IsNotEmpty()
  countryCode!: string;

  @ApiProperty({ example: '123456', description: '6-digit OTP received via SMS' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be exactly 6 digits' })
  code!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000', description: 'UUID v4 device identifier' })
  @IsUUID(4, { message: 'deviceId must be a valid UUID v4' })
  deviceId!: string;

  @ApiProperty({ example: 'Chrome on Windows 11', description: 'Human-readable device name' })
  @IsString()
  @IsNotEmpty()
  deviceName!: string;

  @ApiProperty({ enum: DeviceType, example: DeviceType.WEB })
  @IsEnum(DeviceType)
  deviceType!: DeviceType;
}
