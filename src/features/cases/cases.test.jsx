import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import CaseList from './CaseList';

// Shared mock fns (via vi.hoisted so they exist before the hoisted vi.mock factory runs).
// insert/eq/single are shared across every `from()` call, so assertions on them are
// unambiguous regardless of how many times `.from('cases')` is invoked (list-load vs create).
const { insertMock, eqMock, singleMock } = vi.hoisted(() => ({
  insertMock: vi.fn().mockReturnThis(),
  eqMock: vi.fn().mockResolvedValue({ data: [{ id: 'case-1', name: 'Existing Case' }], error: null }),
  singleMock: vi.fn().mockResolvedValue({ data: { id: 'case-2', name: 'New Case' }, error: null }),
}));

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }) },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: eqMock,
      insert: insertMock,
      single: singleMock,
    })),
  },
}));

describe('CaseList', () => {
  it('lists existing cases and creates a new one', async () => {
    render(
      <MemoryRouter>
        <CaseList />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Existing Case')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/case name/i), { target: { value: 'New Case' } });
    fireEvent.click(screen.getByRole('button', { name: /create case/i }));

    // Discriminating assertions: these fail if createCase is reduced to a no-op,
    // unlike the old `expect(supabase.from).toHaveBeenCalledWith('cases')` check
    // (which passed from the initial list-load alone).
    await waitFor(() =>
      expect(insertMock).toHaveBeenCalledWith({ owner_id: 'user-1', name: 'New Case' })
    );
    await waitFor(() => expect(screen.getByText('New Case')).toBeInTheDocument());
  });
});
