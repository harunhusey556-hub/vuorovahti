import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { STORAGE_KEY } from './app/storage'

/**
 * Koko poikkeustyönkulku käyttöliittymän kautta:
 * merkitse Mikko sairaaksi → hyväksy sijainen → vuoro siirtynyt → loki → kumoa.
 */
describe('poikkeustyönkulku (UI)', () => {
  beforeEach(() => {
    // Vain Date jäädytetään (ajastimet ennallaan, jotta user-event toimii): ke 25.11.2026 klo 6.40.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 25, 6, 40))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('sairastuminen, sijaisen hyväksyntä, loki ja kumoa', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByRole('heading', { name: /Päivän vuorot – keskiviikko 25\.11\./ })).toBeInTheDocument()
    expect(screen.getByText(/Ei avoimia vuoroja/)).toBeInTheDocument()

    // 1. Merkitse Mikko sairaaksi koko päiväksi.
    await user.click(screen.getByRole('button', { name: 'Merkitse poissa: Mikko Moppinen' }))
    const dialog = screen.getByRole('dialog', { name: 'Merkitse poissa: Mikko Moppinen' })
    expect(within(dialog).getByText('Avautuvat vuorot (3)')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Merkitse poissa ja avaa vuorot' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // 2. Avoimet vuorot kiireellisyysjärjestyksessä; terveysasemalle ei löydy sijaista.
    const exceptions = screen.getByRole('region', { name: /Avoimet vuorot – kiireellisin ensin/ })
    const cards = within(exceptions).getAllByRole('article')
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual([
      'Avoin vuoro: Terveysasema Kuusikko 5.45–7.45',
      'Avoin vuoro: Mäntymäen koulu, liikuntasali 15.30–17.30',
      'Avoin vuoro: Hammasklinikka Hymyhuone 18.00–19.00',
    ])
    expect(within(cards[0]!).getByText('Kukaan ei sovi suoraan tähän aikaan.')).toBeInTheDocument()

    // 3. Hyväksy paras ehdotus koulun vuoroon yhdellä klikkauksella.
    const school = cards[1]!
    expect(within(school).getByText('Aino Ämpärinen')).toBeInTheDocument()
    expect(within(school).getByText(/Pätevyys ok: lattianhoito/)).toBeInTheDocument()
    await user.click(within(school).getByRole('button', { name: 'Hyväksy Aino Ämpärinen vuoroon Mäntymäen koulu, liikuntasali' }))

    // 4. Vuoro on siirtynyt Ainon riville ja poistunut avoimista.
    const ainoRow = screen.getByRole('listitem', { name: 'Aino Ämpärinen' })
    expect(within(ainoRow).getByRole('button', { name: /Mäntymäen koulu, liikuntasali 15\.30–17\.30/ })).toBeInTheDocument()
    expect(within(exceptions).getAllByRole('article')).toHaveLength(2)

    // 5. Loki kertoo kuka, mitä ja milloin.
    const log = screen.getByRole('list', { name: 'Tapahtumat uusin ensin' })
    const entries = within(log).getAllByRole('listitem')
    expect(entries[0]).toHaveTextContent(/Sijainen: Aino Ämpärinen → Mäntymäen koulu/)
    expect(entries[0]).toHaveTextContent(/Eeva Esimerkki \(työnjohtaja\)/)
    expect(entries[0]).toHaveTextContent(/25\.11\. klo 6\.40/)
    expect(entries[1]).toHaveTextContent(/Poissaolo: Mikko Moppinen sairas/)

    // 6. Asiakkaalle ilmoitettava: viestipohja syntyy terveysaseman vuorolle.
    await user.click(within(cards[0]!).getByRole('button', { name: 'Merkitse asiakkaalle ilmoitettavaksi' }))
    const message = screen.getByLabelText('Viestipohja asiakkaalle') as HTMLTextAreaElement
    expect(message.value).toMatch(/^Hei Hanna Hoitola,/)

    // 7. Tila tallentuu localStorageen.
    expect(localStorage.getItem(STORAGE_KEY)).toContain('customerNotice')

    // 8. Kumoa (kahdesti) palauttaa koulun vuoron avoimeksi.
    const undo = screen.getByRole('button', { name: '↶ Kumoa' })
    await user.click(undo)
    await user.click(undo)
    expect(within(exceptions).getAllByRole('article')).toHaveLength(3)
    expect(within(ainoRow).queryByRole('button', { name: /Mäntymäen koulu/ })).not.toBeInTheDocument()
    expect(within(log).getAllByRole('listitem')[0]).toHaveTextContent(/^.*Kumottu: Sijainen: Aino/)
  })

  it('jako kahdelle: Jussi sairaaksi → porraskäytävän vuoro Kaisalle ja Pertille → kumoa', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Merkitse poissa: Jussi Harjanne' }))
    await user.click(screen.getByRole('button', { name: 'Merkitse poissa ja avaa vuorot' }))

    const exceptions = screen.getByRole('region', { name: /Avoimet vuorot – kiireellisin ensin/ })
    const stairs = within(exceptions).getByRole('article', { name: 'Avoin vuoro: As Oy Kuusenkerkkä 8.00–9.30' })
    expect(within(stairs).getByText(/Peräkkäin: Kaisa Kiiltola 10\.00–10\.45 \+ Pertti Pyyhkönen 10\.45–11\.30/)).toBeInTheDocument()
    await user.click(within(stairs).getByRole('button', { name: 'Jaa' }))

    const kaisa = screen.getByRole('listitem', { name: 'Kaisa Kiiltola' })
    const pertti = screen.getByRole('listitem', { name: 'Pertti Pyyhkönen' })
    expect(within(kaisa).getByRole('button', { name: /As Oy Kuusenkerkkä 10\.00–10\.45/ })).toBeInTheDocument()
    expect(within(pertti).getByRole('button', { name: /As Oy Kuusenkerkkä 10\.45–11\.30/ })).toBeInTheDocument()
    const log = screen.getByRole('list', { name: 'Tapahtumat uusin ensin' })
    expect(within(log).getAllByRole('listitem')[0]).toHaveTextContent(/Jaettu kahdelle: As Oy Kuusenkerkkä/)

    await user.click(screen.getByRole('button', { name: '↶ Kumoa' }))
    expect(within(kaisa).queryByRole('button', { name: /As Oy Kuusenkerkkä 10\.00/ })).not.toBeInTheDocument()
    expect(within(exceptions).getByRole('article', { name: 'Avoin vuoro: As Oy Kuusenkerkkä 8.00–9.30' })).toBeInTheDocument()
  })
})
