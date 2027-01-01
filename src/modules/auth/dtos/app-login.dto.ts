import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';
import { APP_LOGIN_STATE_PATTERN } from '../app-login.constant';

export class ClaimAppLoginDto {
  @ApiProperty({ description: 'State nhận từ POST /api/auth/app-login/state' })
  @IsString()
  @Matches(APP_LOGIN_STATE_PATTERN, { message: 'state is malformed' })
  state: string;
}
