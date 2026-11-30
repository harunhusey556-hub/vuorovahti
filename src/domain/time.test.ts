import { describe, expect, it } from 'vitest'
import { addDays, formatHours, formatTime, isoWeek, parseTime, weekStartOf } from './time'

describe('aika', () => {
  it('viikko alkaa maanantaista myös sunnuntaina ja vuodenvaihde toimii', () => {
    expect(weekStartOf('2026-11-29')).toBe('2026-11-23')
    expect(weekStartOf('2026-11-23')).toBe('2026-11-23')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('kellonajat ja tunnit suomalaisittain', () => {
    expect(formatTime(5 * 60 + 45)).toBe('5.45')
    expect(parseTime('06:30')).toBe(390)
    expect(parseTime('25:00')).toBeNull()
    expect(formatHours(32.5)).toBe('32,5 h')
  })

  it('ISO-viikkonumero myös vuodenvaihteessa', () => {
    expect(isoWeek('2026-11-30')).toBe(49)
    expect(isoWeek('2021-01-04')).toBe(1)
    expect(isoWeek('2024-12-30')).toBe(1)
    expect(isoWeek('2027-01-04')).toBe(1)
    expect(isoWeek('2026-12-28')).toBe(53)
  })
})
