import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { supabase } from '../../lib/supabaseClient';
import CaseList from './CaseList';

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }) },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: [{ id: 'case-1', name: 'Existing Case' }], error: null }),
      insert: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: { id: 'case-2', name: 'New Case' }, error: null }),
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

    await waitFor(() => expect(supabase.from).toHaveBeenCalledWith('cases'));
  });
});
