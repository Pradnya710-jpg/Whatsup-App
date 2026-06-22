import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RefreshTokenDto {
  @ApiProperty({ description: 'The refresh token received during login or last refresh' })
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}
