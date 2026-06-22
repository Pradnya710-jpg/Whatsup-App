import { IsString, IsNotEmpty, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RequestOtpDto {
  @ApiProperty({ example: '+919876543210', description: 'Phone number in E.164 format' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+[1-9]\d{6,14}$/, {
    message: 'phoneNumber must be in E.164 format e.g. +919876543210',
  })
  phoneNumber!: string;

  @ApiProperty({ example: '+91', description: 'Country dial code' })
  @IsString()
  @IsNotEmpty()
  countryCode!: string;
}
