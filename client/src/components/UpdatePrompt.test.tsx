import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { UpdatePrompt } from './UpdatePrompt'

const sw = vi.hoisted(() => ({ needRefresh: false, setNeedRefresh: vi.fn(), updateServiceWorker: vi.fn() }))
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [sw.needRefresh, sw.setNeedRefresh],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: sw.updateServiceWorker,
  }),
}))

beforeEach(() => {
  sw.needRefresh = false
})

describe('UpdatePrompt', () => {
  it('stays hidden until a new version is waiting', () => {
    render(<UpdatePrompt />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('reloads into the new version only when asked', async () => {
    sw.needRefresh = true
    render(<UpdatePrompt />)
    const user = userEvent.setup()
    expect(screen.getByRole('status')).toHaveTextContent('A new version of Fearless Buyer is ready.')

    await user.click(screen.getByRole('button', { name: 'Later' }))
    expect(sw.setNeedRefresh).toHaveBeenCalledWith(false)
    expect(sw.updateServiceWorker).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Reload' }))
    expect(sw.updateServiceWorker).toHaveBeenCalledWith(true)
  })
})
