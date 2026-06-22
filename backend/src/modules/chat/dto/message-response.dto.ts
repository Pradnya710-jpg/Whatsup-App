import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ReplyPreviewDto {
  @ApiProperty() id!: string;
  @ApiProperty() content!: string;
  @ApiProperty() senderId!: string;
}

export class MessageResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() chatId!: string;
  @ApiProperty() senderId!: string;
  @ApiProperty() type!: string;
  @ApiProperty() content!: string;
  @ApiPropertyOptional() mediaUrl!: string | null;
  @ApiProperty() status!: string;
  @ApiProperty() isEdited!: boolean;
  @ApiPropertyOptional() editedAt!: Date | null;
  @ApiPropertyOptional({ type: ReplyPreviewDto }) replyTo!: ReplyPreviewDto | null;
  @ApiProperty() createdAt!: Date;
}
