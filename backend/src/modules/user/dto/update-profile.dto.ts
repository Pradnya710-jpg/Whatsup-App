import { IsString, IsOptional, MinLength, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'John Doe', minLength: 2, maxLength: 25 })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(25)
  name?: string;

  @ApiPropertyOptional({ example: 'Hey there! I am using WhatsUp.', maxLength: 139 })
  @IsOptional()
  @IsString()
  @MaxLength(139)
  bio?: string;
}
