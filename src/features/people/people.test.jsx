import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { supabase } from '../../lib/supabaseClient';
import PersonList from './PersonList';

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }),
    },
    from: vi.fn((table) => {
      if (table === 'case_people') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockResolvedValue({
            data: [{ role: 'petitioner', people: { id: 'p1', display_name: 'Ana Gomez', profile: {} } }],
            error: null,
          }),
          insert: vi.fn().mockResolvedValue({ error: null }),
        };
      }
      return {
        insert: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: { id: 'p2' }, error: null }),
      };
    }),
  },
}));

describe('PersonList', () => {
  it('lists people already on the case and adds a new one with a role', async () => {
    render(<PersonList caseId="case-1" />);

    await waitFor(() => expect(screen.getByText(/ana gomez/i)).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Carlos Lopez' } });
    fireEvent.change(screen.getByLabelText(/role/i), { target: { value: 'beneficiary' } });
    fireEvent.click(screen.getByRole('button', { name: /add person/i }));

    await waitFor(() => expect(supabase.from).toHaveBeenCalledWith('people'));
  });
});
