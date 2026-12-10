import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { Store } from '../../../../persistence/loading-store/store'
import {
  closeTestStores,
  createSqliteTestStore
} from '../../../../persistence/persistence-test-harness'
import { OrcaRuntimeService } from '../../../orca-runtime'
import { RpcDispatcher } from '../../dispatcher'
import type { RpcCallerScope } from '../../callers/rpc-caller-scope'
import { COMPUTER_METHODS } from './computer'

const host = vi.hoisted(() => ({ root: '' }))
vi.mock(import('../../../../persistence/loading-store/user-data-path'), async (importOriginal) => ({
  ...(await importOriginal()),
  getCanonicalUserDataPath: () => host.root
}))

afterEach(async () => {
  await closeTestStores()
  if (host.root) {
    await rm(host.root, { recursive: true, force: true })
  }
})

it('only lets the host owner persist enablement while settings remain readable when disabled', async () => {
  host.root = await mkdtemp(join(tmpdir(), 'orca-computer-owner-'))
  const store = createSqliteTestStore(Store, { dataFile: join(host.root, 'profile.json') })
  const runtime = new OrcaRuntimeService(store)
  const call = (callerScope: RpcCallerScope, method: string, params: unknown = {}) =>
    new RpcDispatcher({ runtime, methods: COMPUTER_METHODS, callerScope }).dispatch({
      id: 'computer-settings',
      authToken: 'test',
      method,
      params
    })
  const owner: RpcCallerScope = { kind: 'owner' }
  await expect(call(owner, 'computer.setEnabled', { enabled: false })).resolves.toMatchObject({
    ok: true,
    result: { enabled: false }
  })
  const paired: RpcCallerScope = { kind: 'runtime-paired', grants: ['desktop-control'] }
  await expect(call(paired, 'computer.setEnabled', { enabled: true })).resolves.toMatchObject({
    ok: false,
    error: { code: 'permission_denied' }
  })
  await expect(
    call({ kind: 'mobile' }, 'computer.setEnabled', { enabled: true })
  ).resolves.toMatchObject({
    ok: false,
    error: { code: 'forbidden' }
  })
  await expect(call(owner, 'computer.setEnabled', { enabled: 'true' })).resolves.toMatchObject({
    ok: false,
    error: { code: 'invalid_argument' }
  })
  await expect(call(paired, 'computer.getSettings')).resolves.toMatchObject({
    ok: true,
    result: { enabled: false }
  })
  await expect(call(owner, 'computer.listApps')).resolves.toMatchObject({
    ok: false,
    error: { code: 'computer_use_disabled' }
  })
  await expect(call(owner, 'computer.setEnabled', { enabled: true })).resolves.toMatchObject({
    ok: true,
    result: { enabled: true }
  })
})
