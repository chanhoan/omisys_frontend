import { describe, expect, it } from 'vitest'

import { preorderState } from './preorder-state'

const now = new Date('2026-12-30T12:00:00')
const at = (state: string, startDateTime: string | null, endDateTime: string | null) => preorderState({ state, startDateTime, endDateTime }, now)

describe('preorderState', () => {
  it.each([
    ['OPEN_FOR_ORDER', '2026-12-01T00:00:00', '2026-12-31T00:00:00', 'open'],
    ['OPEN_FOR_ORDER', '2026-09-01T00:00:00', '2026-09-30T00:00:00', 'closed'],
    ['OPEN_FOR_ORDER', '2026-12-01T00:00:00', '2026-12-30T12:00:00', 'closed'],
    ['OPEN_FOR_ORDER', '2027-01-01T00:00:00', '2027-01-31T00:00:00', 'scheduled'],
    ['OPEN_FOR_ORDER', null, null, 'open'],
    ['INITIALIZED', '2027-01-01T00:00:00', '2027-01-31T00:00:00', 'scheduled'],
    ['INITIALIZED', '2026-09-01T00:00:00', '2026-09-30T00:00:00', 'closed'],
    ['CANCELED', '2026-12-01T00:00:00', '2026-12-31T00:00:00', 'closed'],
    ['COMPLETED', '2026-12-01T00:00:00', '2026-12-31T00:00:00', 'closed'],
  ])('%s from %s to %s is %s', (state, start, end, expected) => {
    expect(at(state, start, end)).toBe(expected)
  })
})
