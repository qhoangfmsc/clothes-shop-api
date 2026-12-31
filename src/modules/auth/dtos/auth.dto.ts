import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({ description: 'Google ID token from frontend Sign-In' })
  @IsString()
  @IsNotEmpty()
  idToken: string;
}

export class RefreshTokenDto {
  @ApiProperty({ description: 'Refresh token' })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class ResendCodeDto {
  @ApiProperty({ description: 'Mã phiên đăng nhập trả về từ POST /api/auth/google' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  challengeId: string;
}

export class VerifyCodeDto extends ResendCodeDto {
  @ApiProperty({ example: '123456', description: 'Mã 6 chữ số trong email' })
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code: string;
}
