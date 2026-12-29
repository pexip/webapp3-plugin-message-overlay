import { type Button, registerPlugin } from '@pexip/plugin-api'
import { createSelectRoomForm } from './forms/createSelectRoomForm'
import { getMessageOverlay } from './messageOverlay'
import { createInputMessageForm } from './forms/createInputMessageForm'
import { setPlugin } from './plugin'
import { logger } from './logger'
import { i18next } from './i18n'

const {
  VITE_PLUGIN_NAME: pluginName,
  VITE_PLUGIN_VERSION: pluginVersion,
  VITE_GIT_HASH: gitHash,
  VITE_BUILD_DATE: buildDate
} = import.meta.env

const [majorVersion] = pluginVersion.split('.')
const version = Number(majorVersion)

console.log(
  `Webapp3 plugin ${pluginName} v${pluginVersion} (${gitHash}, ${buildDate})`
)

const plugin = await registerPlugin({
  id: pluginName,
  version
})

setPlugin(plugin)

const icon =
  '<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="rgb(50, 50, 50)"><path d="M240-320h320v-80H240v80Zm400 0h80v-80h-80v80ZM240-480h80v-80h-80v80Zm160 0h320v-80H400v80ZM160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm0 0v-480 480Z"/></svg>'

let button: Button<'toolbar'> | null = null
let creatingButton = false
let buttonRequest = Symbol('button request')
let buttonShouldBeVisible = false
// Creation waits for removal, so only one button can be pending.
let buttonPendingRemoval: Button<'toolbar'> | null = null
let removalInProgress: Promise<boolean> | null = null

const setButton = (nextButton: Button<'toolbar'> | null): void => {
  button = nextButton
}

const setCreatingButton = (isCreating: boolean): void => {
  creatingButton = isCreating
}

const breakoutRooms = new Map<string, string>()

plugin.events.authenticatedWithConference.add(() => {
  breakoutRooms.clear()
})

plugin.events.breakoutBegin.add((breakoutRoom) => {
  breakoutRooms.set(breakoutRoom.breakout_uuid, '')
})

plugin.events.breakoutEnd.add((breakoutRoom) => {
  breakoutRooms.delete(breakoutRoom.breakout_uuid)
})

plugin.events.conferenceStatus.add(async ({ id, status }) => {
  if (breakoutRooms.has(id) && status.breakoutName !== undefined) {
    breakoutRooms.set(id, status.breakoutName)
  }

  buttonShouldBeVisible = !status.directMedia && status.started
  if (buttonShouldBeVisible) {
    await addButton()
  } else {
    await removeButton()
  }
})

plugin.events.languageSelect.add(async (language) => {
  await i18next.changeLanguage(language).catch(logger.error)
  if (button !== null) {
    await removeButton()
    await addButton()
  }
})

const canAddButton = (): boolean =>
  !creatingButton && (button === null || button === buttonPendingRemoval)

const addButton = async (): Promise<void> => {
  if (!canAddButton()) {
    return
  }
  const request = buttonRequest
  try {
    setCreatingButton(true)
    if (!(await removePendingButton()) || request !== buttonRequest) {
      return
    }
    if (button !== null) {
      return
    }
    const newButton = await plugin.ui.addButton({
      position: 'toolbar',
      tooltip: i18next.t('setMessageOverlay'),
      icon: {
        custom: {
          main: icon,
          hover: icon
        }
      },
      roles: ['chair']
    })
    if (request !== buttonRequest) {
      buttonPendingRemoval = newButton
      await removePendingButton()
      return
    }
    setButton(newButton)
    newButton.onClick.add(handleClickButton)
  } catch (e) {
    logger.error(e)
  } finally {
    setCreatingButton(false)
    if (request !== buttonRequest && buttonShouldBeVisible) {
      await addButton()
    }
  }
}

const removeButton = async (): Promise<void> => {
  buttonRequest = Symbol('button removal')
  if (button !== null) {
    buttonPendingRemoval = button
  }
  await removePendingButton()
}

const removePendingButton = async (): Promise<boolean> => {
  if (removalInProgress !== null) {
    return await removalInProgress
  }
  if (buttonPendingRemoval === null) {
    return true
  }

  removalInProgress = tryRemoveButton(buttonPendingRemoval).finally(() => {
    removalInProgress = null
  })
  return await removalInProgress
}

const tryRemoveButton = async (
  buttonToRemove: Button<'toolbar'>
): Promise<boolean> => {
  try {
    await buttonToRemove.remove()
    buttonPendingRemoval = null
    if (button === buttonToRemove) {
      setButton(null)
    }
    return true
  } catch (e) {
    logger.error(e)
    return false
  }
}

const handleClickButton = async (): Promise<void> => {
  const empty = 0
  if (breakoutRooms.size > empty) {
    await createSelectRoomForm(breakoutRooms)
  } else {
    const roomId = 'main'
    let currentMessage = ''

    try {
      currentMessage = await getMessageOverlay(roomId)
    } catch (e) {
      logger.error(e)
    }
    await createInputMessageForm(roomId, currentMessage)
  }
}
