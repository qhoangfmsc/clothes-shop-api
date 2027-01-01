import { DEFAULT_JWT_SECRET } from '@common/constants/security.constant';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from './auth.constant';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { TokenService } from './token.service';

const SECRET = 'test-secret';
const user = {
  id: 'u1',
  email: 'a@b.com',
  name: 'A',
  image: '',
  role: 'user',
  permissions: [],
  status: 'active',
  tokenVersion: 0,
  createdAt: new Date(),
};

function setup(found: any = user) {
  const jwtService = new JwtService({ secret: SECRET });
  const configService = {
    get: jest.fn((key: string, fallback?: string) => (key === 'JWT_SECRET' ? SECRET : fallback)),
  } as unknown as ConfigService;
  const userRepo: any = {
    findOne: jest.fn(async () => found),
    update: jest.fn(async () => undefined),
  };
  const userService: any = { revokeTokens: jest.fn(async () => undefined) };
  const audit: any = { record: jest.fn(async () => undefined) };
  const googleAuth: any = { resolve: jest.fn(async () => ({ email: user.email, name: 'A', picture: '', sub: 'g1' })) };
  const twoFactor: any = { start: jest.fn(async () => ({ mfaRequired: true, challengeId: 'c1' })) };
  const tokenService = new TokenService(jwtService, configService, audit);
  const service = new AuthService(userRepo, googleAuth, userService, tokenService, twoFactor);
  const strategy = new JwtStrategy(configService, userRepo);
  return { service, strategy, jwtService, userRepo, userService, twoFactor, audit };
}

async function login(service: AuthService, jwtService: JwtService) {
  (service as any).userRepo.save = jest.fn(async (u: any) => u);
  const { accessToken, refreshToken } = (await service.googleLogin('a.b.c')) as { accessToken: string; refreshToken: string };
  return {
    accessToken,
    refreshToken,
    access: jwtService.decode(accessToken) as JwtPayload,
    refresh: jwtService.decode(refreshToken) as JwtPayload,
  };
}

// 401 / 2202 cho mọi lý do khiến refresh token không dùng được
const invalidRefreshToken = { status: 401, response: { errorCode: 2202, message: 'Invalid refresh token' } };

describe('AuthService tokens', () => {
  it('signs access and refresh tokens with different `type` claims', async () => {
    const { service, jwtService } = setup();
    const { access, refresh } = await login(service, jwtService);
    expect(access.type).toBe('access');
    expect(refresh.type).toBe('refresh');
  });

  it('issues a new access token from a refresh token', async () => {
    const { service, jwtService } = setup();
    const { refreshToken } = await login(service, jwtService);
    const result = await service.refreshToken(refreshToken);
    expect((jwtService.decode(result.accessToken) as JwtPayload).type).toBe('access');
  });

  it('rejects an access token used as a refresh token', async () => {
    const { service, jwtService } = setup();
    const { accessToken } = await login(service, jwtService);
    await expect(service.refreshToken(accessToken)).rejects.toMatchObject(invalidRefreshToken);
  });

  it('rejects a legacy token without a `type` claim', async () => {
    const { service, jwtService } = setup();
    const legacy = jwtService.sign({ sub: user.id, email: user.email, role: user.role });
    await expect(service.refreshToken(legacy)).rejects.toMatchObject(invalidRefreshToken);
  });

  it('rejects refresh for a disabled user', async () => {
    const { service, jwtService, userRepo } = setup();
    const { refreshToken } = await login(service, jwtService);
    userRepo.findOne.mockResolvedValue({ ...user, status: 'disabled' });
    await expect(service.refreshToken(refreshToken)).rejects.toMatchObject(invalidRefreshToken);
  });

  it('rejects refresh for a user that no longer exists, and for garbage', async () => {
    const { service, jwtService, userRepo } = setup();
    const { refreshToken } = await login(service, jwtService);
    userRepo.findOne.mockResolvedValue(null);
    await expect(service.refreshToken(refreshToken)).rejects.toMatchObject(invalidRefreshToken);
    await expect(service.refreshToken('not-a-jwt')).rejects.toMatchObject(invalidRefreshToken);
  });

  it('answers 401 / 2201 from getMe when the user is gone, and returns the user otherwise', async () => {
    await expect(setup(null).service.getMe('u1')).rejects.toMatchObject({
      status: 401,
      response: { errorCode: 2201, message: 'User not found' },
    });
    expect((await setup().service.getMe('u1')).user.email).toBe(user.email);
  });
});

describe('token revocation (tokenVersion)', () => {
  it('stamps both tokens with the user token version as `tv`', async () => {
    const { service, jwtService, userRepo } = setup({ ...user, tokenVersion: 3 });
    userRepo.findOne.mockResolvedValue({ ...user, tokenVersion: 3 });
    const { access, refresh } = await login(service, jwtService);
    expect([access.tv, refresh.tv]).toEqual([3, 3]);
  });

  it('rejects refresh and access tokens once the user version moved on', async () => {
    const { service, strategy, jwtService, userRepo } = setup();
    const { refreshToken, access } = await login(service, jwtService);
    userRepo.findOne.mockResolvedValue({ ...user, tokenVersion: 1 });
    await expect(service.refreshToken(refreshToken)).rejects.toMatchObject(invalidRefreshToken);
    await expect(strategy.validate(access)).rejects.toMatchObject({ status: 401 });
  });

  it('accepts a legacy token without `tv` while the version is 0, and rejects it after a logout', async () => {
    const { service, strategy, jwtService, userRepo } = setup();
    const legacyRefresh = jwtService.sign({ sub: user.id, email: user.email, role: user.role, type: 'refresh' });
    await expect(service.refreshToken(legacyRefresh)).resolves.toHaveProperty('accessToken');
    await expect(strategy.validate({ sub: 'u1', email: user.email, role: 'user', type: 'access' })).resolves.toMatchObject({ id: 'u1' });
    userRepo.findOne.mockResolvedValue({ ...user, tokenVersion: 1 });
    await expect(service.refreshToken(legacyRefresh)).rejects.toMatchObject(invalidRefreshToken);
  });

  it('logout revokes the tokens of that user through the user module and succeeds when repeated', async () => {
    const { service, userService } = setup();
    await expect(service.logout('u1')).resolves.toEqual({ success: true });
    await expect(service.logout('u1')).resolves.toEqual({ success: true });
    expect(userService.revokeTokens).toHaveBeenCalledTimes(2);
    expect(userService.revokeTokens).toHaveBeenCalledWith('u1');
  });
});

describe('JwtStrategy.validate', () => {
  it('accepts an access token payload', async () => {
    const { strategy } = setup();
    await expect(strategy.validate({ sub: 'u1', email: 'a@b.com', role: 'user', type: 'access' })).resolves.toMatchObject({ id: 'u1' });
  });

  it('rejects a refresh token payload and a payload without `type`', async () => {
    const { strategy } = setup();
    await expect(strategy.validate({ sub: 'u1', email: 'a@b.com', role: 'user', type: 'refresh' })).rejects.toMatchObject({ status: 401 });
    await expect(strategy.validate({ sub: 'u1', email: 'a@b.com', role: 'user' } as any)).rejects.toMatchObject({ status: 401 });
  });

  it('exposes the dev default secret in one place', () => {
    expect(DEFAULT_JWT_SECRET).toBe('dev-secret-change-me');
  });
});

describe('admin two-factor requirement', () => {
  const admin = { ...user, role: 'admin' };

  it('gives an admin a challenge instead of tokens', async () => {
    const { service, twoFactor, audit } = setup(admin);
    await expect(service.googleLogin('a.b.c')).resolves.toEqual({ mfaRequired: true, challengeId: 'c1' });
    expect(twoFactor.start).toHaveBeenCalledWith(expect.objectContaining({ role: 'admin' }));
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejects admin access and refresh tokens without the `mfa` claim, accepts them with it', async () => {
    const { service, strategy, jwtService } = setup(admin);
    const claims = { sub: 'u1', email: user.email, role: 'admin' };
    await expect(strategy.validate({ ...claims, type: 'access' })).rejects.toMatchObject({ status: 401 });
    await expect(strategy.validate({ ...claims, type: 'access', mfa: true })).resolves.toMatchObject({ id: 'u1' });
    await expect(service.refreshToken(jwtService.sign({ ...claims, type: 'refresh' }))).rejects.toMatchObject(invalidRefreshToken);
    const refreshed = await service.refreshToken(jwtService.sign({ ...claims, type: 'refresh', mfa: true }));
    expect((jwtService.decode(refreshed.accessToken) as JwtPayload).mfa).toBe(true);
  });
});
