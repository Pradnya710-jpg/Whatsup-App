import { IsMongoId, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateDirectChatDto {
  @ApiProperty({ description: 'MongoDB ObjectId of the user to start a chat with' })
  @IsMongoId()
  userId!: string;

  @ApiPropertyOptional({ description: 'Optional first message to send', maxLength: 4096 })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  message?: string;
}
