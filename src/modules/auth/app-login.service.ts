import { throwAppError } from '@common/exceptions/app.exception';
import { EAuthErrorCode } from '@common/exceptions/error-codes';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThan, Raw, Repository } from 'typeorm';
import { APP_LOGIN_STATE_TTL_SECONDS } from './app-login.constant';
import { generateState, hashState } from './app-login.util';
import { AppLoginState } from './app-login-state.entity';

/** State một lần mà app xin trước khi mở `/app-login`; DB chỉ giữ hash */
@Injectable()
export class AppLoginService {
  constructor(
    @InjectRepository(AppLoginState)
    private readonly stateRepo: Repository<AppLoginState>,
  ) {}

  async issue() {
    // Dọn khi chèn: bảng chỉ lớn lên qua đường này nên không cần job định kỳ
    await this.stateRepo.delete({ expiresAt: LessThan(new Date()) });
    const state = generateState();
    const expiresAt = new Date(Date.now() + APP_LOGIN_STATE_TTL_SECONDS * 1000);
    await this.stateRepo.save(this.stateRepo.create({ stateHash: hashState(state), expiresAt }));
    return { state, expiresIn: APP_LOGIN_STATE_TTL_SECONDS };
  }

  /** Compare-and-set: một câu UPDATE có điều kiện nên các claim đồng thời chỉ một bên thắng */
  async claim(state: string, userId: string): Promise<void> {
    const { affected } = await this.stateRepo.update(
      { stateHash: hashState(state), usedAt: IsNull(), expiresAt: Raw((column) => `${column} > now()`) },
      { usedAt: new Date(), userId },
    );
    if (!affected) throwAppError(EAuthErrorCode.AUTH_APP_LOGIN_STATE_INVALID);
  }
}
