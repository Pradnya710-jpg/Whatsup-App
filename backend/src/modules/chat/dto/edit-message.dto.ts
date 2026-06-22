import { IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class EditMessageDto {
  @ApiProperty({ example: 'Corrected message text', maxLength: 4096 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  content!: string;
}
