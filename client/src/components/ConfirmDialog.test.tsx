import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ConfirmDialog } from './ConfirmDialog'

describe('ConfirmDialog', () => {
  it('still lets you cancel when only the confirm action is unavailable', async () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        isOpen
        title="Delete Produce?"
        description="This removes the empty section."
        cancelLabel="Keep section"
        confirmLabel="Delete section"
        isBusy={false}
        isConfirmDisabled
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    )

    expect(screen.getByRole('button', { name: 'Delete section' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Keep section' }))

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
