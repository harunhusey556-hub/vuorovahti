// Lohkon teksti valitaan leveyden mukaan niin, ettei mikään rivi katkea kesken kirjaimen.

export type Measure = (text: string, size: 11 | 12) => number

// Reunat, täyte ja pieni varmuusvara.
const CHROME_PX = 9

let context: CanvasRenderingContext2D | null | undefined

// Todellinen tekstin leveys canvasilla; ilman canvasia (testit) reilu arvio.
export const measureText: Measure = (text, size) => {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) return text.length * (size === 12 ? 6.6 : 5.6)
  context.font = `${size === 12 ? 600 : 400} ${size}px Inter, system-ui, sans-serif`
  // Canvas ei tunne lohkon kirjainväliä (styles.css: .blk letter-spacing -0.02em).
  return context.measureText(text).width - text.length * size * 0.02
}

// Lyhenteen tavutus kapeimpiin lohkoihin (jaetut ja osittain avatut vuorot).
const HYPHENATED: Record<string, [string, string]> = {
  Terveysasema: ['Terveys-', 'asema'],
  Hoivakoti: ['Hoiva-', 'koti'],
  Toimisto: ['Toimis-', 'to'],
  Kauppakeskus: ['Kauppa-', 'keskus'],
  Klinikka: ['Klinik-', 'ka'],
  Tilitoimisto: ['Tili-', 'toimisto'],
  Taloyhtiö: ['Talo-', 'yhtiö'],
  Ravintola: ['Ravin-', 'tola'],
  Kuntosali: ['Kunto-', 'sali'],
  Päiväkoti: ['Päivä-', 'koti'],
  Varasto: ['Varas-', 'to'],
}

export function nameLines(name: string, shortName: string, px: number, measure: Measure = measureText): string[] {
  const fits = (line: string) => measure(line, 12) + CHROME_PX <= px
  const words = name.split(' ')
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
  const candidates = [[name], ...splits, [shortName], HYPHENATED[shortName], ['…']]
  return candidates.find((lines) => lines?.every(fits)) ?? []
}

export function firstFitting(options: string[], px: number, measure: Measure = measureText): string | undefined {
  return options.find((text) => measure(text, 11) + CHROME_PX <= px)
}
