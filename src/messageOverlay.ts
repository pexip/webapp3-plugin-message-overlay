import { plugin } from './plugin'

interface ConferenceWithSendRequest {
  sendRequest: (
    request: unknown
  ) => Promise<{ data: { result: { text?: string } } | null }>
}

const getConference = (): ConferenceWithSendRequest => {
  if (plugin === null) {
    throw new Error('Plugin is not initialized.')
  }

  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- `plugin.conference` is typed as `any`
  return plugin.conference as unknown as ConferenceWithSendRequest
}

const getMessagePath = (roomId: string, action: 'get' | 'set'): string => {
  const messagePath = action === 'get' ? 'get_message_text' : 'set_message_text'

  return roomId === 'main'
    ? messagePath
    : `breakouts/${roomId}/${messagePath}`
}

export const getMessageOverlay = async (roomId: string): Promise<string> => {
  const conference = getConference()
  const response = await conference.sendRequest({
    method: 'GET',
    path: getMessagePath(roomId, 'get')
  })

  return response.data?.result.text ?? ''
}

export const setMessageOverlay = async (
  roomId: string,
  text: string
): Promise<void> => {
  await getConference().sendRequest({
    method: 'POST',
    path: getMessagePath(roomId, 'set'),
    payload: { text }
  })
}
