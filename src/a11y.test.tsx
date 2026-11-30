import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { expect, it } from 'vitest'
import App from './App'

// jsdom ei laske värejä, joten kontrasti tarkistetaan selaimessa; tämä kattaa rakenteen ja nimet.
const violations = async () =>
  (await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } })).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)

it('saavutettavuus: perusnäkymä, päätösjono ja dialogi', async () => {
  const user = userEvent.setup()
  render(<App />)
  expect(await violations()).toEqual([])
  await user.click(screen.getByRole('button', { name: 'Mikko Moppinen' }))
  expect(await violations()).toEqual([])
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Merkitse poissa' }))
  expect(await violations()).toEqual([])
  await user.click(screen.getByRole('button', { name: 'Merkitse poissa ja avaa vuorot' }))
  expect(await violations()).toEqual([])
})
