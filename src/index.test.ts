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

    const [conferenceStatusHandler] =
      vi.mocked(conferenceStatusAdd).mock.lastCall ?? []
    if (conferenceStatusHandler === undefined) {
      throw new Error('Conference status handler was not registered')
    }

    const statusEvent = (directMedia: boolean): ConferenceStatusEvent => ({
      id: 'main',
      status: { directMedia, started: true }
    })

    const pendingRequest = conferenceStatusHandler(statusEvent(false))
    await conferenceStatusHandler(statusEvent(true))
    await conferenceStatusHandler(statusEvent(false))

    expect(addButton).toHaveBeenCalledOnce()

    pendingAdd.resolve(mockButton)
    await pendingRequest

    expect(mockButton.remove).toHaveBeenCalledOnce()
    expect(retriedButton.remove).not.toHaveBeenCalled()
    expect(retriedButton.onClick.add).toHaveBeenCalledOnce()
    expect(addButton).toHaveBeenCalledTimes(expectedAddAttempts)
  })
})
