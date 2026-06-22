import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * What the API returns for each contact entry.
 * displayName = nickname (if set) else the contact's real name.
 */
export class ContactResponseDto {
  @ApiProperty({ description: 'Contact record id' })
  id!: string;

  @ApiProperty({ description: 'The saved user\'s id' })
  userId!: string;

  @ApiProperty({ description: 'Phone number of the contact' })
  phoneNumber!: string;

  @ApiPropertyOptional({ description: 'Custom nickname set by the owner' })
  nickname!: string | null;

  @ApiProperty({ description: 'Resolved display name: nickname if set, otherwise real name' })
  displayName!: string | null;

  @ApiPropertyOptional({ description: 'Their profile photo URL (null if hidden by privacy)' })
  avatarUrl!: string | null;

  @ApiPropertyOptional({ description: 'Their bio (null if hidden by privacy)' })
  bio!: string | null;

  @ApiProperty()
  isOnline!: boolean;

  @ApiPropertyOptional()
  lastSeen!: Date | null;

  @ApiProperty()
  isProfileComplete!: boolean;

  @ApiProperty({ description: 'When this contact was saved' })
  savedAt!: Date;
}
