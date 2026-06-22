import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ParticipantDto {
  @ApiProperty() userId!: string;
  @ApiProperty() role!: string;
  @ApiPropertyOptional() name!: string | null;
  @ApiPropertyOptional() avatarUrl!: string | null;
  @ApiProperty() isOnline!: boolean;
  @ApiPropertyOptional() lastSeen!: string | null;
}

export class LastMessagePreviewDto {
  @ApiProperty() id!: string;
  @ApiProperty() content!: string;
  @ApiProperty() type!: string;
  @ApiProperty() senderId!: string;
  @ApiProperty() status!: string;
  @ApiProperty() createdAt!: Date;
}

export class ChatResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() type!: string;
  @ApiPropertyOptional() name!: string | null;
  @ApiPropertyOptional() avatarUrl!: string | null;
  @ApiProperty({ type: [ParticipantDto] }) participants!: ParticipantDto[];
  @ApiPropertyOptional({ type: LastMessagePreviewDto }) lastMessage!: LastMessagePreviewDto | null;
  @ApiProperty() unreadCount!: number;
  @ApiPropertyOptional() lastMessageAt!: Date | null;
  @ApiProperty() createdAt!: Date;
}
