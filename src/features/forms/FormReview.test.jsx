import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { supabase } from '../../lib/supabaseClient';
import FormReview from './FormReview';

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: vi.fn(() => ({ insert: vi.fn().mockResolvedValue({ error: null }) })),
  },
}));

vi.mock('./engine/fillPdf', () => ({
  fillPdf: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
}));

global.fetch = vi.fn().mockResolvedValue({
  arrayBuffer: () => Promise.resolve(new Uint8Array([9, 9, 9]).buffer),
});
global.URL.createObjectURL = vi.fn().mockReturnValue('blob:mock');
global.URL.revokeObjectURL = vi.fn();

const mappingConfig = {
  formType: 'I-130',
  edition: '2025-03',
  pdfAsset: '/assets/forms/i-130.pdf',
  fields: [{ pdfField: 'PetitionerFamilyName', source: { role: 'petitioner', path: 'biographic.familyName' } }],
};

const people = [{ id: 'p1', role: 'petitioner', display_name: 'Ana Gomez', profile: { biographic: { familyName: 'Gomez' } } }];

describe('FormReview', () => {
  it('shows resolved field values and generates on click', async () => {
    render(<FormReview caseId="case-1" people={people} mappingConfig={mappingConfig} />);

    const input = screen.getByDisplayValue('Gomez');
    expect(input).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => expect(supabase.from).toHaveBeenCalledWith('generated_forms'));
  });
});
