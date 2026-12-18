import { ConfigService } from '@nestjs/config';
import { GoogleAuthService } from './google-auth.service';

const unauthorized = (errorCode: number, message: string) => ({ status: 401, response: { errorCode, message } });

function setup() {
  const config = {
    get: jest.fn((key: string, fallback = '') => (key === 'GOOGLE_CLIENT_ID' ? 'our-client' : fallback)),
  } as unknown as ConfigService;
  const service = new GoogleAuthService(config);
  const client = { verifyIdToken: jest.fn(), getToken: jest.fn(), getTokenInfo: jest.fn() };
  (service as unknown as { client: typeof client }).client = client;
  return { service, client };
}

const ticket = (payload: Record<string, string> | undefined) => ({ getPayload: () => payload });

describe('GoogleAuthService.verifyIdToken', () => {
  it('maps a valid payload', async () => {
    const { service, client } = setup();
    client.verifyIdToken.mockResolvedValue(ticket({ email: 'a@b.com', name: 'A', picture: 'p', sub: 'g1' }));
    await expect(service.verifyIdToken('t')).resolves.toEqual({ email: 'a@b.com', name: 'A', picture: 'p', sub: 'g1' });
  });

  it('rejects a token without an email (2210)', async () => {
    const { service, client } = setup();
    client.verifyIdToken.mockResolvedValue(ticket({ sub: 'g1' }));
    await expect(service.verifyIdToken('t')).rejects.toMatchObject(unauthorized(2210, 'Invalid Google token: missing email'));
    client.verifyIdToken.mockResolvedValue(ticket(undefined));
    await expect(service.verifyIdToken('t')).rejects.toMatchObject(unauthorized(2210, 'Invalid Google token: missing email'));
  });

  it('turns a library failure into 2210', async () => {
    const { service, client } = setup();
    client.verifyIdToken.mockRejectedValue(new Error('bad signature'));
    await expect(service.verifyIdToken('t')).rejects.toMatchObject(unauthorized(2210, 'Invalid Google token'));
  });
});

describe('GoogleAuthService.exchangeAuthCode', () => {
  it('verifies the id_token it receives and keeps that error as is (not re-wrapped)', async () => {
    const { service, client } = setup();
    client.getToken.mockResolvedValue({ tokens: { id_token: 'idt' } });
    client.verifyIdToken.mockResolvedValue(ticket({ sub: 'g1' }));
    await expect(service.exchangeAuthCode('code')).rejects.toMatchObject(unauthorized(2210, 'Invalid Google token: missing email'));
  });

  it('rejects an exchange that returns no usable token (2211)', async () => {
    const { service, client } = setup();
    client.getToken.mockResolvedValue({ tokens: {} });
    await expect(service.exchangeAuthCode('code')).rejects.toMatchObject(unauthorized(2211, 'No token received from Google'));
  });

  it('turns a library failure into 2211', async () => {
    const { service, client } = setup();
    client.getToken.mockRejectedValue(new Error('invalid_grant'));
    await expect(service.exchangeAuthCode('code')).rejects.toMatchObject(unauthorized(2211, 'Failed to exchange authorization code'));
  });
});

describe('GoogleAuthService.fetchUserInfo', () => {
  afterEach(() => jest.restoreAllMocks());
  const mockFetch = (impl: () => unknown) => jest.spyOn(globalThis, 'fetch').mockImplementation(impl as never);

  it('maps a valid userinfo response', async () => {
    mockFetch(async () => ({ ok: true, json: async () => ({ email: 'a@b.com', name: 'A', picture: 'p', sub: 'g1' }) }));
    await expect(setup().service.fetchUserInfo('at')).resolves.toEqual({ email: 'a@b.com', name: 'A', picture: 'p', sub: 'g1' });
  });

  it('rejects a non-OK response (2212)', async () => {
    mockFetch(async () => ({ ok: false }));
    await expect(setup().service.fetchUserInfo('at')).rejects.toMatchObject(unauthorized(2212, 'Failed to fetch Google user info'));
  });

  it('rejects userinfo without an email (2210)', async () => {
    mockFetch(async () => ({ ok: true, json: async () => ({ sub: 'g1' }) }));
    await expect(setup().service.fetchUserInfo('at')).rejects.toMatchObject(unauthorized(2210, 'Google user info missing email'));
  });

  it('turns a network failure into 2212', async () => {
    mockFetch(async () => {
      throw new Error('ECONNRESET');
    });
    await expect(setup().service.fetchUserInfo('at')).rejects.toMatchObject(unauthorized(2212, 'Failed to verify Google access token'));
  });
});

describe('GoogleAuthService.verifyAccessToken', () => {
  afterEach(() => jest.restoreAllMocks());
  const userinfo = () =>
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation((async () => ({ ok: true, json: async () => ({ email: 'a@b.com', sub: 'g1' }) })) as never);

  it('reads userinfo when the token was issued to our client', async () => {
    const { service, client } = setup();
    client.getTokenInfo.mockResolvedValue({ aud: 'our-client' });
    userinfo();
    await expect(service.verifyAccessToken('at')).resolves.toMatchObject({ email: 'a@b.com', sub: 'g1' });
  });

  it('rejects a token issued to another client before reading userinfo (2210)', async () => {
    const { service, client } = setup();
    client.getTokenInfo.mockResolvedValue({ aud: 'other-client' });
    const fetchSpy = userinfo();
    await expect(service.verifyAccessToken('at')).rejects.toMatchObject(
      unauthorized(2210, 'Google access token was not issued for this app'),
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects every token when GOOGLE_CLIENT_ID is not configured (2210)', async () => {
    const { service, client } = setup();
    (service as unknown as { clientId: string }).clientId = '';
    client.getTokenInfo.mockResolvedValue({ aud: '' });
    await expect(service.verifyAccessToken('at')).rejects.toMatchObject(
      unauthorized(2210, 'Google access token was not issued for this app'),
    );
  });

  it('turns a tokeninfo failure into 2212', async () => {
    const { service, client } = setup();
    client.getTokenInfo.mockRejectedValue(new Error('invalid_token'));
    await expect(service.verifyAccessToken('at')).rejects.toMatchObject(unauthorized(2212, 'Failed to verify Google access token'));
  });
});
