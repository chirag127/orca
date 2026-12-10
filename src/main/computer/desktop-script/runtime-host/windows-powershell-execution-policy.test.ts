import { describe, expect, it } from 'vitest'
import { isExecutionPolicyBlocked } from './windows-powershell-execution-policy'

describe('Windows execution-policy retry boundary', () => {
  it('does not retry antivirus or application-control denials as execution-policy failures', () => {
    expect(isExecutionPolicyBlocked('SecurityError: ScriptContainedMaliciousContent')).toBe(false)
    expect(
      isExecutionPolicyBlocked(
        'UnauthorizedAccess: script contains malicious content and has been blocked by your antivirus software'
      )
    ).toBe(false)
    expect(isExecutionPolicyBlocked('SecurityError: blocked by AppLocker')).toBe(false)
    expect(
      isExecutionPolicyBlocked('SecurityError: blocked by Windows Defender Application Control')
    ).toBe(false)
    expect(isExecutionPolicyBlocked('SecurityError: blocked by WDAC')).toBe(false)
    expect(isExecutionPolicyBlocked('SecurityError: about_Execution_Policies')).toBe(true)
    expect(isExecutionPolicyBlocked('UnauthorizedAccessException: file missing')).toBe(false)
  })
})
