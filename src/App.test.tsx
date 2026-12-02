import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { STORAGE_KEY } from './app/storage'

async function openAbsence(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name }))
  await user.click(within(screen.getByRole('dialog', { name })).getByRole('button', { name: 'Merkitse poissa' }))
}

describe('poikkeustyönkulku (UI)', () => {
  beforeEach(() => {
    // Vain Date: user-event tarvitsee oikeat ajastimet.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 25, 6, 40))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('sairastuminen → sijainen → loki → asiakasviesti → tallennus → kumoa', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByRole('heading', { level: 1, name: 'Kaikki vuorot hoidossa' })).toBeInTheDocument()
    expect(screen.getByText(/^Keskiviikko 25\.11\. \(tänään\)$/)).toBeInTheDocument()

    await openAbsence(user, 'Mikko Moppinen')
    const dialog = screen.getByRole('dialog', { name: 'Merkitse poissa: Mikko Moppinen' })
    expect(within(dialog).getByText('Avautuvat vuorot (3)')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Merkitse poissa ja avaa vuorot' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    expect(screen.getByRole('heading', { level: 1, name: '3 vuoroa odottaa päätöstäsi' })).toBeInTheDocument()
    const exceptions = screen.getByRole('list', { name: 'Avoimet vuorot – kiireellisin ensin' })
    const cards = within(exceptions).getAllByRole('article')
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual([
      'Avoin vuoro: Terveysasema Kuusikko 5.45–7.45',
      'Avoin vuoro: Mäntymäen koulu, liikuntasali 15.30–17.30',
      'Avoin vuoro: Hammasklinikka Hymyhuone 18.00–19.00',
    ])
    expect(within(cards[0]!).getByText(/Ei onnistu: ikkuna päättyy 8\.00/)).toBeInTheDocument()

    const school = cards[1]!
    expect(within(school).getByText('Aino Ämpärinen')).toBeInTheDocument()
    expect(within(school).getByText(/Pätevyys ok: lattianhoito/)).toBeInTheDocument()
    await user.click(within(school).getByRole('button', { name: 'Hyväksy Aino Ämpärinen vuoroon Mäntymäen koulu, liikuntasali' }))

    const ainoRow = screen.getByRole('listitem', { name: 'Aino Ämpärinen' })
    expect(within(ainoRow).getByRole('button', { name: /Mäntymäen koulu, liikuntasali 15\.30–17\.30/ })).toBeInTheDocument()
    expect(within(exceptions).getAllByRole('article')).toHaveLength(2)

    const log = screen.getByRole('list', { name: 'Tapahtumat uusin ensin' })
    const entries = within(log).getAllByRole('listitem')
    expect(entries[0]).toHaveTextContent(/Sijainen: Aino Ämpärinen → Mäntymäen koulu/)
    expect(entries[0]).toHaveTextContent(/Eeva Esimerkki \(työnjohtaja\)/)
    expect(entries[0]).toHaveTextContent(/^6\.40.*25\.11\.$/)
    expect(entries[1]).toHaveTextContent(/Poissaolo: Mikko Moppinen sairas/)

    await user.click(within(cards[0]!).getByRole('button', { name: 'Merkitse asiakkaalle ilmoitettavaksi' }))
    const message = screen.getByLabelText('Viestipohja asiakkaalle') as HTMLTextAreaElement
    expect(message.value).toMatch(/^Hei Hanna Hoitola,/)

    expect(localStorage.getItem(STORAGE_KEY)).toContain('customerNotice')

    const undo = screen.getByRole('button', { name: 'Kumoa' })
    await user.click(undo)
    await user.click(undo)
    expect(within(exceptions).getAllByRole('article')).toHaveLength(3)
    expect(within(ainoRow).queryByRole('button', { name: /Mäntymäen koulu/ })).not.toBeInTheDocument()
    expect(within(log).getAllByRole('listitem')[0]).toHaveTextContent(/^.*Kumottu: Sijainen: Aino/)
  })

  it('jako kahdelle: Jussi sairaaksi → porraskäytävän vuoro Kaisalle ja Pertille → kumoa', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openAbsence(user, 'Jussi Harjanne')
    await user.click(screen.getByRole('button', { name: 'Merkitse poissa ja avaa vuorot' }))

    const exceptions = screen.getByRole('list', { name: 'Avoimet vuorot – kiireellisin ensin' })
    const stairs = within(exceptions).getByRole('article', { name: 'Avoin vuoro: As Oy Kuusenkerkkä 8.00–9.30' })
    expect(within(stairs).getByText(/Peräkkäin: Kaisa Kiiltola 10\.00–10\.45 \+ Pertti Pyyhkönen 10\.45–11\.30/)).toBeInTheDocument()
    await user.click(within(stairs).getByRole('button', { name: 'Jaa kahdelle' }))

    const kaisa = screen.getByRole('listitem', { name: 'Kaisa Kiiltola' })
    const pertti = screen.getByRole('listitem', { name: 'Pertti Pyyhkönen' })
    expect(within(kaisa).getByRole('button', { name: /As Oy Kuusenkerkkä 10\.00–10\.45/ })).toBeInTheDocument()
    expect(within(pertti).getByRole('button', { name: /As Oy Kuusenkerkkä 10\.45–11\.30/ })).toBeInTheDocument()
    const log = screen.getByRole('list', { name: 'Tapahtumat uusin ensin' })
    expect(within(log).getAllByRole('listitem')[0]).toHaveTextContent(/Jaettu kahdelle: As Oy Kuusenkerkkä/)

    await user.click(screen.getByRole('button', { name: 'Kumoa' }))
    expect(within(kaisa).queryByRole('button', { name: /As Oy Kuusenkerkkä 10\.00/ })).not.toBeInTheDocument()
    expect(within(exceptions).getByRole('article', { name: 'Avoin vuoro: As Oy Kuusenkerkkä 8.00–9.30' })).toBeInTheDocument()
  })

  it('Merkitse poissa -painike: työntekijä valitaan dialogissa, poissaoleva ei ole valittavissa', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Merkitse poissa' }))
    const dialog = screen.getByRole('dialog', { name: 'Merkitse poissa' })
    const save = within(dialog).getByRole('button', { name: 'Merkitse poissa ja avaa vuorot' })
    expect(save).toBeDisabled()
    await user.selectOptions(within(dialog).getByLabelText('Työntekijä'), 'Mikko Moppinen')
    expect(screen.getByRole('dialog', { name: 'Merkitse poissa: Mikko Moppinen' })).toBeInTheDocument()
    await user.click(save)
    expect(screen.getByRole('heading', { level: 1, name: '3 vuoroa odottaa päätöstäsi' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Merkitse poissa' }))
    const options = within(screen.getByRole('dialog')).getAllByRole('option').map((o) => o.textContent)
    expect(options).not.toContain('Mikko Moppinen')
  })

  it('kokeiluvihje avaa dialogin, Tab pysyy dialogissa ja poissaolon voi perua', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Merkitse Mikko sairaaksi' }))
    const dialog = screen.getByRole('dialog', { name: 'Merkitse poissa: Mikko Moppinen' })
    for (let i = 0; i < 10; i++) {
      await user.tab()
      expect(dialog).toContainElement(document.activeElement as HTMLElement)
    }
    await user.click(within(dialog).getByRole('button', { name: 'Merkitse poissa ja avaa vuorot' }))
    expect(screen.queryByRole('button', { name: 'Merkitse Mikko sairaaksi' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Mikko Moppinen' }))
    const sheet = screen.getByRole('dialog', { name: 'Mikko Moppinen' })
    expect(within(sheet).getByText('Sairas koko päivän')).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: 'Merkitse poissa' })).not.toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Peru poissaolo' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Kaikki vuorot hoidossa' })).toBeInTheDocument()
    const log = screen.getByRole('list', { name: 'Tapahtumat uusin ensin' })
    expect(within(log).getAllByRole('listitem')[0]).toHaveTextContent(/Poissaolo peruttu: Mikko Moppinen .* 3 vuoroa palautettiin/)
  })

  it('työntekijän nimestä aukeavat pätevyydet, avaimet ja päivän vuorot', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Aino Ämpärinen' }))
    const sheet = screen.getByRole('dialog', { name: 'Aino Ämpärinen' })
    expect(within(sheet).getByText('lattianhoito')).toBeInTheDocument()
    expect(within(sheet).getByText('SK-11, MK-4')).toBeInTheDocument()
    expect(within(sheet).getByText('18.00–19.30 Päiväkoti Satakieli')).toBeInTheDocument()
  })

  it('Escillä peruttu veto ei siirrä vuoroa eikä avaa sitä napin vapautuksessa', async () => {
    render(<App />)
    const row = screen.getByRole('listitem', { name: 'Mikko Moppinen' })
    const block = within(row).getAllByRole('button')[1]!
    // jsdom ei toteuta osumatestiä.
    document.elementsFromPoint = () => [row]
    fireEvent.pointerDown(block, { button: 0, pointerType: 'mouse', clientX: 0, clientY: 0 })
    fireEvent.pointerMove(block, { pointerType: 'mouse', clientX: 40, clientY: 0 })
    expect(document.querySelector('.drag-status')).not.toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.pointerUp(block, { pointerType: 'mouse' })
    fireEvent.click(block)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Seuraava tavallinen napsautus avaa vuoron taas.
    await new Promise((resolve) => setTimeout(resolve))
    fireEvent.click(block)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    Reflect.deleteProperty(document, 'elementsFromPoint')
  })

  it('säännön rikkova veto kysyy vahvistuksen: Peruuta jättää vuoron, Siirrä silti siirtää ja kirjaa poikkeuksen', async () => {
    const user = userEvent.setup()
    render(<App />)
    const mikko = screen.getByRole('listitem', { name: 'Mikko Moppinen' })
    const pertti = screen.getByRole('listitem', { name: 'Pertti Pyyhkönen' })
    const dental = () => within(mikko).queryByRole('button', { name: /^Hammasklinikka Hymyhuone/ })
    // jsdom ei toteuta osumatestiä eikä mittoja: pudotus osuu Pertin riville akselin loppuun (20.00).
    document.elementsFromPoint = () => [pertti]
    const dragToPertti = () => {
      const block = dental()!
      fireEvent.pointerDown(block, { button: 0, pointerType: 'mouse', clientX: 0, clientY: 0 })
      fireEvent.pointerMove(block, { pointerType: 'mouse', clientX: 40, clientY: 0 })
      fireEvent.pointerUp(block, { pointerType: 'mouse' })
    }

    dragToPertti()
    const ask = screen.getByRole('dialog', { name: 'Siirretäänkö silti?' })
    expect(within(ask).getByText('Ei avainta/kulkukorttia HH-6.')).toBeInTheDocument()
    expect(within(ask).getByText('Puuttuva pätevyys: sairaalasiivous.')).toBeInTheDocument()
    expect(within(ask).getByRole('button', { name: 'Peruuta' })).toHaveFocus()
    await user.click(within(ask).getByRole('button', { name: 'Peruuta' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(dental()).toBeInTheDocument()

    await new Promise((resolve) => setTimeout(resolve))
    dragToPertti()
    await user.click(within(screen.getByRole('dialog', { name: 'Siirretäänkö silti?' })).getByRole('button', { name: 'Siirrä silti' }))
    expect(dental()).not.toBeInTheDocument()
    expect(within(pertti).getByRole('button', { name: 'Hammasklinikka Hymyhuone 20.00–21.00, ristiriita' })).toBeInTheDocument()
    expect(screen.getAllByText(/Mikko Moppinen → Pertti Pyyhkönen, klo 18\.00 → 20\.00 \(vahvistettu poikkeus: aikaikkuna ylittyy, puuttuva pätevyys, ei avainta\)/).length).toBeGreaterThan(0)
    Reflect.deleteProperty(document, 'elementsFromPoint')
  })

  it('nimisolussa ei ole toimintoja; ikkuna avautuu näppäimistöllä ja sulkeutuu Esc:llä tai taustasta', async () => {
    const user = userEvent.setup()
    render(<App />)
    const row = screen.getByRole('listitem', { name: 'Mikko Moppinen' })
    expect(within(row).queryByRole('button', { name: /poissa/i })).not.toBeInTheDocument()
    const name = within(row).getByRole('button', { name: 'Mikko Moppinen' })
    expect(name).toHaveAttribute('aria-haspopup', 'dialog')

    name.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'Mikko Moppinen' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(name).toHaveFocus()

    await user.keyboard(' ')
    await user.click(screen.getByRole('dialog').parentElement!)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(name).toHaveFocus()

    // Poissaolon lomakkeen sulkeminen palauttaa kohdistuksen samaan nimeen.
    await user.keyboard('{Enter}')
    await user.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'Merkitse poissa: Mikko Moppinen' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(name).toHaveFocus()
  })

  it('aikaväli ja lisätieto merkitään ikkunasta; solussa lyhyt tila, ikkunassa koko teksti', async () => {
    const user = userEvent.setup()
    render(<App />)
    await openAbsence(user, 'Mikko Moppinen')
    await user.click(screen.getByRole('radio', { name: 'Muu poissaolo' }))
    await user.type(screen.getByLabelText('Lisätieto (valinnainen)'), 'lääkäri')
    await user.click(screen.getByRole('radio', { name: 'Aikavälillä' }))
    await user.click(screen.getByRole('button', { name: 'Merkitse poissa ja avaa vuorot' }))

    const row = screen.getByRole('listitem', { name: 'Mikko Moppinen' })
    expect(within(row).getByText('Poissa')).toBeInTheDocument()
    expect(within(row).getByText('klo 12.00–14.00')).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Mikko Moppinen' }))
    expect(within(screen.getByRole('dialog')).getByText('Poissa (lääkäri) klo 12.00–14.00')).toBeInTheDocument()
  })

  it('menneen päivän ikkunassa on vain tiedot', async () => {
    vi.setSystemTime(new Date(2026, 10, 27, 6, 40))
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /^ma\s?23\.11\./i }))
    await user.click(screen.getByRole('button', { name: 'Mikko Moppinen' }))
    const sheet = screen.getByRole('dialog', { name: 'Mikko Moppinen' })
    expect(within(sheet).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Sulje'])
  })

  it('demon kellon voi siirtää, ja nyt-viiva seuraa sitä', async () => {
    const user = userEvent.setup()
    render(<App />)
    const clock = screen.getByRole('combobox', { name: 'Demon kello' })
    expect(screen.getByText('Nyt 6.40')).toBeInTheDocument()
    await user.selectOptions(clock, '14.00')
    expect(screen.getByText('Nyt 14.00')).toBeInTheDocument()
    await user.selectOptions(clock, '6.40')
  })
})
