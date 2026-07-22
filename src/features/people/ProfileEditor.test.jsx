import { render, screen, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';
import ProfileEditor from './ProfileEditor';

describe('ProfileEditor', () => {
  it('saves nested field values under the correct profile path', () => {
    const onSave = vi.fn();
    render(<ProfileEditor profile={{}} onSave={onSave} />);

    fireEvent.change(screen.getByLabelText('Family Name (Last Name)'), { target: { value: 'Gomez' } });
    fireEvent.change(screen.getByLabelText('Given Name (First Name)'), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText('Date of Birth'), { target: { value: '1990-01-15' } });
    fireEvent.change(screen.getByLabelText('Gender'), { target: { value: 'Female' } });
    fireEvent.change(screen.getByLabelText('City/Town/Village of Birth'), { target: { value: 'Madrid' } });
    fireEvent.change(screen.getByLabelText('Country of Birth'), { target: { value: 'Spain' } });
    fireEvent.change(screen.getByLabelText('Street Address'), { target: { value: '123 Main St' } });
    fireEvent.change(screen.getByLabelText('City or Town'), { target: { value: 'New York' } });
    fireEvent.change(screen.getByLabelText('Country'), { target: { value: 'United States' } });
    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        biographic: expect.objectContaining({ familyName: 'Gomez' }),
        mailingAddress: expect.objectContaining({ street: '123 Main St' }),
      })
    );
  });

  it('blocks save when a required field is empty', () => {
    const onSave = vi.fn();
    render(<ProfileEditor profile={{}} onSave={onSave} />);

    fireEvent.click(screen.getByRole('button', { name: /save profile/i }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/required/i)).toBeInTheDocument();
  });

  it('does not crash when profile is null or undefined', () => {
    const onSave = vi.fn();
    render(<ProfileEditor profile={null} onSave={onSave} />);

    expect(() => {
      fireEvent.change(screen.getByLabelText('Family Name (Last Name)'), { target: { value: 'Gomez' } });
    }).not.toThrow();
    expect(screen.getByLabelText('Family Name (Last Name)').value).toBe('Gomez');
  });
});
