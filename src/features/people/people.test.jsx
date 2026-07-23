import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import PersonList from './PersonList';

const { eqMock, updateMock, reloadMock, addPersonMock } = vi.hoisted(() => ({
  eqMock: vi.fn().mockResolvedValue({ error: null }),
  updateMock: vi.fn(),
  reloadMock: vi.fn(),
  addPersonMock: vi.fn(),
}));
updateMock.mockImplementation(() => ({ eq: eqMock }));

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: vi.fn(() => ({ update: updateMock })),
  },
}));

const completeProfile = {
  biographic: {
    familyName: 'Gomez',
    givenName: 'Ana',
    dateOfBirth: '1990-01-01',
    gender: 'Female',
    cityOfBirth: 'Bogota',
    countryOfBirth: 'Colombia',
  },
  mailingAddress: { street: '1 Main St', city: 'Miami', country: 'United States' },
};

describe('PersonList', () => {
  it('renders people from props and adds a new one via the addPerson prop', () => {
    const people = [{ id: 'p1', display_name: 'Ana Gomez', role: 'petitioner', profile: completeProfile }];
    render(<PersonList people={people} loading={false} addPerson={addPersonMock} reload={reloadMock} />);

    expect(screen.getByText(/ana gomez/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Carlos Lopez' } });
    fireEvent.change(screen.getByLabelText(/role/i), { target: { value: 'beneficiary' } });
    fireEvent.click(screen.getByRole('button', { name: /add person/i }));

    expect(addPersonMock).toHaveBeenCalledWith({ displayName: 'Carlos Lopez', role: 'beneficiary' });
  });

  it('saves an edited profile and reloads people from the shared source of truth', async () => {
    const people = [{ id: 'p1', display_name: 'Ana Gomez', role: 'petitioner', profile: completeProfile }];
    render(<PersonList people={people} loading={false} addPerson={addPersonMock} reload={reloadMock} />);

    fireEvent.click(screen.getByRole('button', { name: /edit profile/i }));
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(() => expect(eqMock).toHaveBeenCalledWith('id', 'p1'));
    expect(updateMock).toHaveBeenCalledWith({ profile: completeProfile });
    expect(reloadMock).toHaveBeenCalled();
  });
});
