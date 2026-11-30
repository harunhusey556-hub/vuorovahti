import { describe, expect, it } from 'vitest'
import { firstFitting, nameLines, type Measure } from './blockText'

const measure: Measure = (text) => text.length * 6

describe('lohkon teksti', () => {
  const name = 'Tilitoimisto Numerola'

  it('käyttää koko nimeä, kahta riviä, lyhennettä tai tavutusta leveyden mukaan', () => {
    expect(nameLines(name, 'Tilitoimisto', 140, measure)).toEqual([name])
    expect(nameLines(name, 'Tilitoimisto', 90, measure)).toEqual(['Tilitoimisto', 'Numerola'])
    expect(nameLines('Hammasklinikka Hymyhuone', 'Klinikka', 60, measure)).toEqual(['Klinikka'])
    expect(nameLines(name, 'Tilitoimisto', 60, measure)).toEqual(['Tili-', 'toimisto'])
  })

  it('ei koskaan palauta riviä, joka ei mahdu', () => {
    for (let px = 0; px <= 160; px++) {
      for (const line of nameLines(name, 'Tilitoimisto', px, measure)) expect(measure(line, 12)).toBeLessThanOrEqual(px)
    }
    expect(nameLines(name, 'Tilitoimisto', 16, measure)).toEqual(['…'])
    expect(nameLines(name, 'Tilitoimisto', 5, measure)).toEqual([])
  })

  it('pudottaa kellonajan alkuaikaan ja lopulta pois', () => {
    expect(firstFitting(['18.00–19.00', '18.00'], 80, measure)).toBe('18.00–19.00')
    expect(firstFitting(['18.00–19.00', '18.00'], 45, measure)).toBe('18.00')
    expect(firstFitting(['18.00–19.00', '18.00'], 20, measure)).toBeUndefined()
  })
})
