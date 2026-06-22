import { IsArray, ArrayMinSize, IsMongoId } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AddMembersDto {
  @ApiProperty({ description: 'User IDs to add to the group', minItems: 1 })
  @IsArray()
  @ArrayMinSize(1)
  @IsMongoId({ each: true })
  memberIds!: string[];
}
