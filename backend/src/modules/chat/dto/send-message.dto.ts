import { IsString, MaxLength, IsEnum, IsOptional, IsMongoId, IsUrl } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MessageType } from '../schemas/message.schema';

export class SendMessageDto {
  @ApiProperty({ example: 'Hello!', maxLength: 4096 })
  @IsString()
  @MaxLength(4096)
  content!: string;

  @ApiPropertyOptional({ enum: MessageType, default: 'text' })
  @IsOptional()
  @IsEnum(MessageType)
  type?: MessageType;

  @ApiPropertyOptional({ description: 'Message id being replied to' })
  @IsOptional()
  @IsMongoId()
  replyTo?: string;

  @ApiPropertyOptional({ description: 'CDN URL of uploaded media (images, videos)' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  mediaUrl?: string;
}
