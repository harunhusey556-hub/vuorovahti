import type { RegionId } from './types'

export const REGIONS: Record<RegionId, string> = {
  keskusta: 'Keskusta',
  rantala: 'Rantala',
  mantymaki: 'Mäntymäki',
  tehdasalue: 'Tehdasalue',
  kuusikallio: 'Kuusikallio',
}

/**
 * Arvioitu siirtymäaika (min) alueiden välillä julkisilla / omalla autolla.
 * Taulukko on symmetrinen; saman alueen sisällä 10 min.
 */
const TRAVEL: Record<RegionId, Record<RegionId, number>> = {
  keskusta: { keskusta: 10, rantala: 15, mantymaki: 20, tehdasalue: 20, kuusikallio: 25 },
  rantala: { keskusta: 15, rantala: 10, mantymaki: 25, tehdasalue: 30, kuusikallio: 20 },
  mantymaki: { keskusta: 20, rantala: 25, mantymaki: 10, tehdasalue: 15, kuusikallio: 35 },
  tehdasalue: { keskusta: 20, rantala: 30, mantymaki: 15, tehdasalue: 10, kuusikallio: 30 },
  kuusikallio: { keskusta: 25, rantala: 20, mantymaki: 35, tehdasalue: 30, kuusikallio: 10 },
}

export function travelMinutes(from: RegionId, to: RegionId): number {
  return TRAVEL[from][to]
}

export function regionName(id: RegionId): string {
  return REGIONS[id]
}
