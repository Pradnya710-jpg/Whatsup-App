import { IsString, IsNotEmpty, MaxLength, MinLength, IsArray, ArrayMinSize, IsMongoId, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateGroupChatDto {
  @ApiProperty({ minLength: 2, maxLength: 50 })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(50)
  name!: string;

  @ApiProperty({
    description: 'User IDs of members to add (excluding creator — they are added automatically)',
    minItems: 1,
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsMongoId({ each: true })
  memberIds!: string[];

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;
}
