import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { ComputerUseSettingsStore } from './computer-use-settings'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

async function createStore(): Promise<{ root: string; store: ComputerUseSettingsStore }> {
  const root = await mkdtemp(join(tmpdir(), 'orca-computer-settings-'))
  roots.push(root)
  return { root, store: new ComputerUseSettingsStore(root) }
}

it('preserves the default, persists disabling across readers, and serializes updates', async () => {
  const { root, store } = await createStore()
  expect(await store.read()).toEqual({ enabled: true })
  await store.setEnabled(false)
  const other = new ComputerUseSettingsStore(root)
  await expect(other.assertEnabled()).rejects.toMatchObject({ code: 'computer_use_disabled' })
  await Promise.all([store.setEnabled(true), other.setEnabled(false)])
  expect(await store.read()).toEqual({ enabled: false })
  expect(JSON.parse(await readFile(join(root, 'computer-use-settings.json'), 'utf8'))).toEqual({
    version: 1,
    enabled: false
  })
  await other.setEnabled(true)
  await expect(store.assertEnabled()).resolves.toBeUndefined()
})

it('fails closed on malformed or unreadable state without overwriting it', async () => {
  const { root, store } = await createStore()
  const file = join(root, 'computer-use-settings.json')
  for (const content of [
    '{',
    '{}',
    '{"version":1,"enabled":"false"}',
    '{"version":2,"enabled":true}'
  ]) {
    await writeFile(file, content)
    await expect(store.assertEnabled()).rejects.toMatchObject({
      code: 'computer_use_settings_error'
    })
    await expect(store.setEnabled(true)).rejects.toMatchObject({
      code: 'computer_use_settings_error'
    })
    expect(await readFile(file, 'utf8')).toBe(content)
  }
  await rm(file)
  await mkdir(file)
  await expect(store.assertEnabled()).rejects.toMatchObject({ code: 'computer_use_settings_error' })
})
