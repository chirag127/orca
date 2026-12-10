import { mkdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { durableWriteTempPath, writeFileDurable } from '../../filesystem/durable-file-write'
import { withSidecarSnapshotQueue } from '../../filesystem/sidecar-snapshot-file'
import { getCanonicalUserDataPath } from '../../persistence/loading-store/user-data-path'
import { RuntimeClientError } from '../runtime-client-error'
import { assertTeamAllowsComputerUse } from '../computer-team-policy'

export type ComputerUseSettings = { enabled: boolean }

export class ComputerUseSettingsStore {
  private readonly file: string

  constructor(private readonly root: string) {
    this.file = join(resolve(root), 'computer-use-settings.json')
  }

  read(): Promise<ComputerUseSettings> {
    return withSidecarSnapshotQueue(this.file, () => this.readFile())
  }

  setEnabled(enabled: boolean): Promise<ComputerUseSettings> {
    return withSidecarSnapshotQueue(this.file, async () => {
      await this.readFile()
      try {
        await mkdir(this.root, { recursive: true })
        await writeFileDurable(
          durableWriteTempPath(this.file),
          this.file,
          JSON.stringify({ version: 1, enabled }),
          0o600
        )
      } catch (error) {
        throw this.settingsError(error)
      }
      return { enabled }
    })
  }

  async assertEnabled(): Promise<void> {
    if (!(await this.read()).enabled) {
      throw new RuntimeClientError(
        'computer_use_disabled',
        'Computer Use is turned off on this host.'
      )
    }
  }

  private async readFile(): Promise<ComputerUseSettings> {
    let text: string
    try {
      text = await readFile(this.file, 'utf8')
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
        return { enabled: true }
      }
      throw this.settingsError(error)
    }
    try {
      const value: unknown = JSON.parse(text)
      if (
        !value ||
        typeof value !== 'object' ||
        !('version' in value) ||
        value.version !== 1 ||
        !('enabled' in value) ||
        typeof value.enabled !== 'boolean'
      ) {
        throw new Error('Expected version 1 and a boolean enabled value')
      }
      return { enabled: value.enabled }
    } catch (error) {
      throw this.settingsError(error)
    }
  }

  private settingsError(error: unknown): RuntimeClientError {
    return new RuntimeClientError(
      'computer_use_settings_error',
      `Cannot read or persist Computer Use settings (${this.file}): ${error instanceof Error ? error.message : String(error)}. Computer Use remains unavailable until the settings are repaired.`
    )
  }
}

export function computerUseSettingsStore(): ComputerUseSettingsStore {
  return new ComputerUseSettingsStore(getCanonicalUserDataPath())
}

export async function assertHostAllowsComputerUse(): Promise<void> {
  assertTeamAllowsComputerUse()
  await computerUseSettingsStore().assertEnabled()
  assertTeamAllowsComputerUse()
}
