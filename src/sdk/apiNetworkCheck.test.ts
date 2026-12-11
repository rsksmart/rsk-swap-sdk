import { describe, expect, test, beforeEach, afterEach, jest } from '@jest/globals'
import { ApiNetworkCheck } from './apiNetworkCheck'
import { type BitcoinNetworkName } from '../constants/environment'

const API = 'https://api.example.com/api'

const answer = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status })

describe('ApiNetworkCheck should', () => {
  let fetchMock: jest.SpiedFunction<typeof fetch>
  let logger: { warn: jest.Mock<(message: string) => void> }

  const serve = (body: unknown, status = 200): void => {
    fetchMock.mockImplementation(async () => answer(body, status))
  }
  const build = (sdkNetwork: BitcoinNetworkName = 'mainnet', skip = false): ApiNetworkCheck =>
    new ApiNetworkCheck({ api: API, sdkNetwork, logger, skip })

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch')
    logger = { warn: jest.fn<(message: string) => void>() }
  })

  afterEach(() => {
    fetchMock.mockRestore()
    jest.useRealTimers()
  })

  test('read the Bitcoin network from GET /config of the API and not warn when it matches', async () => {
    serve({ bitcoinNetwork: 'mainnet' })
    await expect(build('mainnet').verify()).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('https://api.example.com/api/config', expect.objectContaining({ signal: expect.anything() }))
    expect(logger.warn).not.toHaveBeenCalled()
  })

  test('keep a successful result and not read the API again', async () => {
    serve({ bitcoinNetwork: 'testnet' })
    const check = build('testnet')
    await check.verify()
    await check.verify()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('share one request between calls made at the same time', async () => {
    serve({ bitcoinNetwork: 'mainnet' })
    const check = build('mainnet')
    await Promise.all([check.verify(), check.verify(), check.verify()])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test('throw an error naming both networks when they differ', async () => {
    serve({ bitcoinNetwork: 'testnet' })
    const error = await build('mainnet').verify().catch((e: unknown) => e)
    expect(error).toMatchObject({
      code: 'RskSwap-SDK-010',
      recoverable: false,
      details: { apiNetwork: 'testnet', sdkNetwork: 'mainnet' }
    })
    expect((error as Error).message).toBe('API and SDK use different Bitcoin networks: the API serves testnet and the SDK is set to mainnet')
  })

  test('keep a mismatch and throw it again without reading the API again', async () => {
    serve({ bitcoinNetwork: 'regtest' })
    const check = build('testnet')
    await expect(check.verify()).rejects.toMatchObject({ code: 'RskSwap-SDK-010' })
    await expect(check.verify()).rejects.toMatchObject({ code: 'RskSwap-SDK-010' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  test.each([404, 405])('warn once and continue when the API answers %i, without trying again', async (status) => {
    serve({ message: 'No handler defined for request path' }, status)
    const check = build('mainnet')
    await expect(check.verify()).resolves.toBeUndefined()
    await expect(check.verify()).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('no /config endpoint'))
  })

  test.each([
    ['no bitcoinNetwork', {}],
    ['an unknown network', { bitcoinNetwork: 'signet' }],
    ['a network that is not text', { bitcoinNetwork: 5 }],
    ['a null network', { bitcoinNetwork: null }],
    ['a body that is not an object', 'mainnet'],
    ['a null body', null]
  ])('treat an answer with %s as a failed read: warn, continue and try again on the next call', async (_label, body) => {
    serve(body)
    const check = build('mainnet')
    await expect(check.verify()).resolves.toBeUndefined()
    await expect(check.verify()).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(logger.warn).toHaveBeenCalledTimes(2)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('no known bitcoinNetwork'))
  })

  test('treat a server error as a failed read: warn, continue and try again on the next call', async () => {
    serve({ message: 'boom' }, 500)
    const check = build('mainnet')
    await expect(check.verify()).resolves.toBeUndefined()
    await expect(check.verify()).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('the API answered 500'))
  })

  test('treat a network error as a failed read: warn, continue and try again on the next call', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    const check = build('mainnet')
    await expect(check.verify()).resolves.toBeUndefined()
    await expect(check.verify()).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('fetch failed'))
  })

  test('treat an answer that is not JSON as a failed read', async () => {
    fetchMock.mockImplementation(async () => new Response('<html>gateway</html>', { status: 200 }))
    await expect(build('mainnet').verify()).resolves.toBeUndefined()
    expect(logger.warn).toHaveBeenCalledTimes(1)
  })

  test('treat a request that takes too long as a failed read and try again on the next call', async () => {
    jest.useFakeTimers()
    fetchMock.mockImplementation(async (_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
      })
    }))
    const check = build('mainnet')
    const first = check.verify()
    await jest.advanceTimersByTimeAsync(10_000)
    await expect(first).resolves.toBeUndefined()
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('the request timed out'))
    const second = check.verify()
    await jest.advanceTimersByTimeAsync(10_000)
    await second
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  test('compare on the next call after a failed read', async () => {
    fetchMock.mockImplementationOnce(async () => answer({ message: 'boom' }, 500))
    fetchMock.mockImplementationOnce(async () => answer({ bitcoinNetwork: 'testnet' }))
    const check = build('mainnet')
    await expect(check.verify()).resolves.toBeUndefined()
    await expect(check.verify()).rejects.toMatchObject({ code: 'RskSwap-SDK-010' })
  })

  test('do nothing when the check is skipped', async () => {
    serve({ bitcoinNetwork: 'testnet' })
    await expect(build('mainnet', true).verify()).resolves.toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(logger.warn).not.toHaveBeenCalled()
  })

  test('not repeat in a warning what the API answered', async () => {
    serve({ bitcoinNetwork: 'leak-me', message: 'leak-me' })
    await build('mainnet').verify()
    expect(logger.warn).toHaveBeenCalledTimes(1)
    expect(String(logger.warn.mock.calls[0]?.[0])).not.toContain('leak-me')
  })

  test.each([
    ['plain text', 'leak-me is not json'],
    ['html', '<html>leak-me gateway error</html>'],
    ['broken json', '{"leak-me": ']
  ])('not repeat in a warning any part of a malformed body (%s)', async (_label, body) => {
    fetchMock.mockImplementation(async () => new Response(body, { status: 200 }))
    await build('mainnet').verify()
    expect(logger.warn).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('the answer is not valid JSON'))
    expect(String(logger.warn.mock.calls[0]?.[0])).not.toMatch(/leak|html|\{/)
  })
})
