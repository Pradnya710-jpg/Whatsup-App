import { IsString, IsOptional, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateContactDto {
  @ApiPropertyOptional({
    example: 'John Home',
    description: 'New nickname, or null to clear it',
    maxLength: 25,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(25)
  nickname?: string | null;
}
