import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

const message = { to: 'a@b.com', subject: 's', text: 't' };
const config = (value: string) => ({ get: jest.fn(() => value) }) as unknown as ConfigService;
const failed = { status: 503, response: { errorCode: 2301 } };

describe('MailService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('exchanges the refresh token, then sends with the access token', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'at' })))
      .mockResolvedValueOnce(new Response('{}'));

    await new MailService(config('x')).send(message);

    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      'https://oauth2.googleapis.com/token',
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    ]);
    expect(fetch.mock.calls[1][1]?.headers).toMatchObject({ Authorization: 'Bearer at' });
  });

  it('answers 503 / 2301 when not configured, without calling out', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch');

    await expect(new MailService(config('')).send(message)).rejects.toMatchObject(failed);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['the provider refuses', () => Promise.resolve(new Response('no', { status: 401 }))],
    ['the network fails', () => Promise.reject(new Error('offline'))],
  ])('answers 503 / 2301 when %s', async (_name, answer) => {
    jest.spyOn(globalThis, 'fetch').mockImplementation(answer);

    await expect(new MailService(config('x')).send(message)).rejects.toMatchObject(failed);
  });
});
