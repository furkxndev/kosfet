import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Daha önce verilmiş yenileme jetonu',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  @IsString({ message: 'Yenileme jetonu metin olmalıdır' })
  @IsNotEmpty({ message: 'Yenileme jetonu boş olamaz' })
  refreshToken: string;
}
