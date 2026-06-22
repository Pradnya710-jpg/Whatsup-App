import { IsString, IsNotEmpty, Matches, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AddContactDto {
  @ApiProperty({
    example: '+919876543210',
    description: 'Phone number of the person to add, in E.164 format',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+[1-9]\d{6,14}$/, {
    message: 'phoneNumber must be in E.164 format e.g. +919876543210',
  })
  phoneNumber!: string;

  @ApiPropertyOptional({
    example: 'John Work',
    description: 'Optional custom nickname shown instead of their real name',
    maxLength: 25,
  })
  @IsOptional()
  @IsString()
  @MaxLength(25)
  nickname?: string;
}
