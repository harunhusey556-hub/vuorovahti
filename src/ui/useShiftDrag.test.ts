import { describe, expect, it } from 'vitest'
import { dropStart } from './useShiftDrag'

describe('dropStart', () => {
  const span = 16 * 60

  it('pyöristää lähimpään vartiin', () => {
    expect(dropStart(100, 960, span, 90)).toBe(105)
    expect(dropStart(107, 960, span, 90)).toBe(105)
    expect(dropStart(113, 960, span, 90)).toBe(120)
  })

  it('pitää vuoron akselin sisällä', () => {
    expect(dropStart(-40, 960, span, 90)).toBe(0)
    expect(dropStart(950, 960, span, 90)).toBe(span - 90)
  })
})
