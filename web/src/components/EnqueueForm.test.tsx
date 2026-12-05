import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EnqueueForm } from './EnqueueForm';

const setup = (result: { ok: true } | { ok: false; error: string } = { ok: true }) => {
  const onEnqueue = vi.fn(() => result);
  const onSuccess = vi.fn();
  render(<EnqueueForm nodeCount={5} onEnqueue={onEnqueue} onSuccess={onSuccess} />);
  return { onEnqueue, onSuccess, user: userEvent.setup() };
};

describe('EnqueueForm', () => {
  it('shows required-field errors and does not call the engine', async () => {
    const { onEnqueue, user } = setup();
    await user.clear(screen.getByLabelText('Size (KB)'));
    await user.click(screen.getByRole('button', { name: 'Enqueue packet' }));
    expect(screen.getByText('Choose a source node.')).toBeInTheDocument();
    expect(screen.getByText('Choose a destination node.')).toBeInTheDocument();
    expect(screen.getByText('Enter a size in KB.')).toBeInTheDocument();
    expect(screen.getByLabelText('Source')).toHaveAttribute('aria-invalid', 'true');
    expect(onEnqueue).not.toHaveBeenCalled();
  });

  it('rejects same source/destination and non-positive sizes', async () => {
    const { onEnqueue, user } = setup();
    await user.selectOptions(screen.getByLabelText('Source'), '2');
    await user.selectOptions(screen.getByLabelText('Destination'), '2');
    await user.clear(screen.getByLabelText('Size (KB)'));
    await user.type(screen.getByLabelText('Size (KB)'), '0');
    await user.click(screen.getByRole('button', { name: 'Enqueue packet' }));
    expect(screen.getByText('Destination must differ from the source.')).toBeInTheDocument();
    expect(screen.getByText('Size must be a whole number greater than 0.')).toBeInTheDocument();
    expect(onEnqueue).not.toHaveBeenCalled();
  });

  it('submits valid input and reports success', async () => {
    const { onEnqueue, onSuccess, user } = setup();
    await user.selectOptions(screen.getByLabelText('Source'), '1');
    await user.selectOptions(screen.getByLabelText('Destination'), '4');
    await user.click(screen.getByRole('button', { name: 'Enqueue packet' }));
    expect(onEnqueue).toHaveBeenCalledWith(1, 4, 64);
    expect(onSuccess).toHaveBeenCalled();
  });

  it('shows the engine error message when the engine rejects', async () => {
    const { user } = setup({ ok: false, error: 'Queue full (max 10)' });
    await user.selectOptions(screen.getByLabelText('Source'), '1');
    await user.selectOptions(screen.getByLabelText('Destination'), '3');
    await user.click(screen.getByRole('button', { name: 'Enqueue packet' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Queue full (max 10)');
  });
});
