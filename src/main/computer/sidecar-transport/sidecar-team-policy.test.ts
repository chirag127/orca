import { EventEmitter } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { ComputerUseSettingsStore } from '../settings/computer-use-settings'
import { RuntimeClientError } from '../runtime-client-error'

const policy = vi.hoisted(() => ({ allowed: true, root: '' }))

vi.mock('../../persistence/loading-store/user-data-path', () => ({
  getCanonicalUserDataPath: () => policy.root
}))
const transport = vi.hoisted(() => {
  const state: { send: ReturnType<typeof vi.fn>; child: EventEmitter | undefined } = {
    send: vi.fn(),
    child: undefined
  }
  return state
})

vi.mock('../computer-team-policy', () => ({
  assertTeamAllowsComputerUse: () => {
    if (!policy.allowed) {
      throw new RuntimeClientError(
        'computer_use_disabled',
        'Computer Use is turned off by your team.'
      )
    }
  }
}))
vi.mock('@orca/process-host/fork-process', () => ({
  forkProcess: () => {
    const child = Object.assign(new EventEmitter(), {
      send: transport.send,
      kill: vi.fn(),
      killed: false
    })
    transport.child = child
    return child
  }
}))
vi.mock('../../worker-threads/forked-child-entry-path', () => ({
  getForkedChildEntryPath: () => import.meta.filename
}))

it.each(['team', 'host'])('rejects queued work after %s disablement', async (source) => {
  policy.root = await mkdtemp(join(tmpdir(), 'orca-computer-policy-'))
  const { callComputerSidecarListApps } = await import('./sidecar-client')
  const dispatched = Promise.withResolvers<number>()
  transport.send.mockReset()
  transport.send.mockImplementation((request: { id: number }) => {
    if (transport.send.mock.calls.length === 1) {
      dispatched.resolve(request.id)
    } else {
      queueMicrotask(() =>
        transport.child?.emit('message', {
          id: request.id,
          ok: true,
          result: { apps: [] }
        })
      )
    }
  })
  try {
    const active = callComputerSidecarListApps()
    const firstId = await Promise.race([
      dispatched.promise,
      active.then(() => {
        throw new Error('Request completed before dispatch')
      })
    ])
    const queued = callComputerSidecarListApps()
    const denied = expect(queued).rejects.toMatchObject({ code: 'computer_use_disabled' })
    if (source === 'team') {
      policy.allowed = false
    } else {
      await new ComputerUseSettingsStore(policy.root).setEnabled(false)
    }
    transport.child?.emit('message', { id: firstId, ok: true, result: { apps: [] } })
    await Promise.all([expect(active).resolves.toEqual({ apps: [] }), denied])
    expect(transport.send).toHaveBeenCalledTimes(1)
    await expect(callComputerSidecarListApps()).rejects.toMatchObject({
      code: 'computer_use_disabled'
    })
    expect(transport.send).toHaveBeenCalledTimes(1)
  } finally {
    policy.allowed = true
    await rm(policy.root, { recursive: true, force: true })
  }
})
