import { IsOptional, IsEnum, IsBoolean } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

enum VisibilityThree {
  EVERYONE = 'everyone',
  CONTACTS = 'contacts',
  NOBODY = 'nobody',
}

enum VisibilityTwo {
  EVERYONE = 'everyone',
  CONTACTS = 'contacts',
}

export class UpdatePrivacyDto {
  @ApiPropertyOptional({ enum: VisibilityThree, description: 'Who can see your last seen time' })
  @IsOptional()
  @IsEnum(VisibilityThree)
  lastSeen?: 'everyone' | 'contacts' | 'nobody';

  @ApiPropertyOptional({ enum: VisibilityThree, description: 'Who can see your profile photo' })
  @IsOptional()
  @IsEnum(VisibilityThree)
  profilePhoto?: 'everyone' | 'contacts' | 'nobody';

  @ApiPropertyOptional({ enum: VisibilityThree, description: 'Who can see your bio' })
  @IsOptional()
  @IsEnum(VisibilityThree)
  about?: 'everyone' | 'contacts' | 'nobody';

  @ApiPropertyOptional({ description: 'Whether read receipts are enabled (blue ticks)' })
  @IsOptional()
  @IsBoolean()
  readReceipts?: boolean;

  @ApiPropertyOptional({ enum: VisibilityTwo, description: 'Who can add you to groups' })
  @IsOptional()
  @IsEnum(VisibilityTwo)
  groupAddPermission?: 'everyone' | 'contacts';
}
