import type { CommandHandler } from '../dispatch/dispatch'
import { printResult } from '../output/command-result-output'

type ComputerSettings = { enabled: boolean }

const formatSettings = (value: ComputerSettings): string =>
  `Computer Use on this host: ${value.enabled ? 'enabled' : 'disabled'}`

export const COMPUTER_SETTINGS_HANDLERS: Record<string, CommandHandler> = {
  'computer settings': async ({ client, json }) => {
    const result = await client.call<ComputerSettings>('computer.getSettings', {})
    printResult(result, json, formatSettings)
  },
  'computer enable': async ({ client, json }) => {
    const result = await client.call<ComputerSettings>('computer.setEnabled', { enabled: true })
    printResult(result, json, formatSettings)
  },
  'computer disable': async ({ client, json }) => {
    const result = await client.call<ComputerSettings>('computer.setEnabled', { enabled: false })
    printResult(result, json, formatSettings)
  }
}
