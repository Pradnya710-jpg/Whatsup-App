import { IsString, IsNotEmpty, MaxLength, IsEnum, IsOptional, IsMongoId } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MessageType } from '../schemas/message.schema';

export class SendMessageDto {
  @ApiProperty({ example: 'Hello!', maxLength: 4096 })
  @IsString()
  @IsNotEmpty()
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
}
