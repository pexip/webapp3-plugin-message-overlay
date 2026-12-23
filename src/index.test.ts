import { beforeEach, describe, expect, it, vi } from 'vitest'
import { registerPlugin } from '@pexip/plugin-api'

interface ConferenceStatusEvent {
  id: string
  status: {
    directMedia: boolean
    started: boolean
    breakoutName?: string
  }
}

type ConferenceStatusHandler = (event: ConferenceStatusEvent) => Promise<void>

const { showToast, addButton, mockButton, conferenceStatusAdd } = vi.hoisted(
  () => ({
    showToast: vi.fn(),
    addButton: vi.fn(),
    mockButton: {
      remove: vi.fn(),
      onClick: { add: vi.fn() }
    },
    conferenceStatusAdd: vi.fn<(handler: ConferenceStatusHandler) => void>()
  })
)

const getConferenceStatusHandler = (): ConferenceStatusHandler => {
  const [handler] = vi.mocked(conferenceStatusAdd).mock.lastCall ?? []
  if (handler === undefined) {
    throw new Error('Conference status handler was not registered')
  }
  return handler
}

const conferenceStatusEvent = (
  directMedia: boolean
): ConferenceStatusEvent => ({
  id: 'main',
  status: { directMedia, started: true }
})

vi.mock('@pexip/plugin-api', () => ({
  registerPlugin: vi.fn().mockResolvedValue({
    ui: { showToast, addButton },
    events: {
      authenticatedWithConference: { add: vi.fn() },
      breakoutBegin: { add: vi.fn() },
      breakoutEnd: { add: vi.fn() },
      conferenceStatus: { add: conferenceStatusAdd },
      languageSelect: { add: vi.fn() }
    }
  })
}))

describe('plugin', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    addButton.mockResolvedValue(mockButton)
    vi.resetModules()
    await import('./index')
  })

  it('registers the plugin with a string id', () => {
    expect(registerPlugin).toHaveBeenCalledOnce()
    const [options] = vi.mocked(registerPlugin).mock.lastCall ?? []
    expect(options?.id).toBeTypeOf('string')
  })

  it('retries button creation when visibility becomes eligible while a request is pending', async () => {
    const pendingAdd = Promise.withResolvers<typeof mockButton>()
    const retriedButton = {
      remove: vi.fn(),
      onClick: { add: vi.fn() }
    }
    const expectedAddAttempts = 2
    addButton.mockImplementationOnce(async () => await pendingAdd.promise)
    addButton.mockResolvedValueOnce(retriedButton)

    const handler = getConferenceStatusHandler()
    const pendingRequest = handler(conferenceStatusEvent(false))
    await vi.waitFor(() => {
      expect(addButton).toHaveBeenCalledOnce()
    })
    await handler(conferenceStatusEvent(true))
    await handler(conferenceStatusEvent(false))

    expect(addButton).toHaveBeenCalledOnce()

    pendingAdd.resolve(mockButton)
    await pendingRequest

    expect(mockButton.remove).toHaveBeenCalledOnce()
    expect(retriedButton.remove).not.toHaveBeenCalled()
    expect(retriedButton.onClick.add).toHaveBeenCalledOnce()
    expect(addButton).toHaveBeenCalledTimes(expectedAddAttempts)
  })

  it.each(['rejection', 'throw'])(
    'retains a button after removal fails (%s) and removes it before replacement',
    async (failure) => {
      const handler = getConferenceStatusHandler()
      const expectedAddAttempts = 2
      const expectedRemovalAttempts = 2
      const replacementButton = {
        remove: vi.fn(),
        onClick: { add: vi.fn() }
      }

      await handler(conferenceStatusEvent(false))
      const error = new Error('Removal failed')
      if (failure === 'throw') {
        mockButton.remove.mockImplementationOnce(() => {
          throw error
        })
      } else {
        mockButton.remove.mockRejectedValueOnce(error)
      }
      await handler(conferenceStatusEvent(true))

      expect(mockButton.remove).toHaveBeenCalledOnce()
      expect(addButton).toHaveBeenCalledOnce()

      addButton.mockResolvedValueOnce(replacementButton)
      await handler(conferenceStatusEvent(false))

      expect(mockButton.remove).toHaveBeenCalledTimes(expectedRemovalAttempts)
      expect(addButton).toHaveBeenCalledTimes(expectedAddAttempts)
      expect(replacementButton.onClick.add).toHaveBeenCalledOnce()
    }
  )

  it('shares an ongoing removal across concurrent visibility changes', async () => {
    const handler = getConferenceStatusHandler()
    const pendingRemoval = Promise.withResolvers<undefined>()
    const replacementButton = {
      remove: vi.fn(),
      onClick: { add: vi.fn() }
    }
    const expectedAddAttempts = 2

    await handler(conferenceStatusEvent(false))
    mockButton.remove.mockImplementationOnce(async () => {
      await pendingRemoval.promise
    })
    addButton.mockResolvedValueOnce(replacementButton)

    const firstRemoval = handler(conferenceStatusEvent(true))
    const secondRemoval = handler(conferenceStatusEvent(true))
    const replacement = handler(conferenceStatusEvent(false))

    expect(mockButton.remove).toHaveBeenCalledOnce()
    expect(addButton).toHaveBeenCalledOnce()

    pendingRemoval.resolve(undefined)
    await Promise.all([firstRemoval, secondRemoval, replacement])

    expect(mockButton.remove).toHaveBeenCalledOnce()
    expect(addButton).toHaveBeenCalledTimes(expectedAddAttempts)
    expect(replacementButton.onClick.add).toHaveBeenCalledOnce()
  })

  it('does not create a replacement until stale-button removal succeeds', async () => {
    const pendingAdd = Promise.withResolvers<typeof mockButton>()
    const replacementButton = {
      remove: vi.fn(),
      onClick: { add: vi.fn() }
    }
    const expectedFailedRemovalAttempts = 2
    const expectedAddAttempts = 2
    const expectedRemovalAttempts = 3
    addButton.mockImplementationOnce(async () => await pendingAdd.promise)
    addButton.mockResolvedValueOnce(replacementButton)
    mockButton.remove
      .mockRejectedValueOnce(new Error('Removal failed'))
      .mockRejectedValueOnce(new Error('Removal failed'))

    const handler = getConferenceStatusHandler()
    const pendingRequest = handler(conferenceStatusEvent(false))
    await vi.waitFor(() => {
      expect(addButton).toHaveBeenCalledOnce()
    })
    await handler(conferenceStatusEvent(true))
    await handler(conferenceStatusEvent(false))

    pendingAdd.resolve(mockButton)
    await pendingRequest

    expect(mockButton.remove).toHaveBeenCalledTimes(
      expectedFailedRemovalAttempts
    )
    expect(addButton).toHaveBeenCalledOnce()
    expect(replacementButton.onClick.add).not.toHaveBeenCalled()

    await handler(conferenceStatusEvent(false))

    expect(mockButton.remove).toHaveBeenCalledTimes(expectedRemovalAttempts)
    expect(addButton).toHaveBeenCalledTimes(expectedAddAttempts)
    expect(replacementButton.onClick.add).toHaveBeenCalledOnce()
  })
})
