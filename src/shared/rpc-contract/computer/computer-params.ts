import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const ComputerPermissionsStatusParams = lazyZodSchema(() => z.object({}))

export const ComputerCapabilitiesParams = lazyZodSchema(() => z.object({}))

export const ComputerSettingsParams = lazyZodSchema(() => z.object({}).strict())

export const ComputerSetEnabledParams = lazyZodSchema(() =>
  z.object({ enabled: z.boolean() }).strict()
)
