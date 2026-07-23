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

function mockFetchSuccess() {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    arrayBuffer: () => Promise.resolve(new Uint8Array([9, 9, 9]).buffer),
  });
}

global.URL.createObjectURL = vi.fn().mockReturnValue('blob:mock');
global.URL.revokeObjectURL = vi.fn();

beforeEach(() => {
  mockFetchSuccess();
});

const mappingConfig = {
  formType: 'I-130',
  edition: '2025-03',
  pdfAsset: '/assets/forms/i-130.pdf',
  pdfUrl: '/forms/i-130.pdf',
  fields: [{ pdfField: 'PetitionerFamilyName', source: { role: 'petitioner', path: 'biographic.familyName' } }],
};

const people = [{ id: 'p1', role: 'petitioner', display_name: 'Ana Gomez', profile: { biographic: { familyName: 'Gomez' } } }];

const mappingConfigWithCheckbox = {
  formType: 'I-130',
  edition: '2025-03',
  pdfAsset: '/assets/forms/i-130.pdf',
  pdfUrl: '/forms/i-130.pdf',
  fields: [
    { pdfField: 'PetitionerFamilyName', source: { role: 'petitioner', path: 'biographic.familyName' } },
    { pdfField: 'PetitionerIsMale', source: { role: 'petitioner', path: 'biographic.gender' }, matchValue: 'Male' },
  ],
};

const peopleWithGender = [
  { id: 'p1', role: 'petitioner', display_name: 'Ana Gomez', profile: { biographic: { familyName: 'Gomez', gender: 'Female' } } },
];

describe('FormReview', () => {
  it('shows resolved field values and generates on click', async () => {
    render(<FormReview caseId="case-1" people={people} mappingConfig={mappingConfig} />);

    const input = screen.getByDisplayValue('Gomez');
    expect(input).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => expect(supabase.from).toHaveBeenCalledWith('generated_forms'));
  });

  it('renders a matchValue field as a checkbox and passes the overridden boolean to fillPdf', async () => {
    const { fillPdf } = await import('./engine/fillPdf');
    fillPdf.mockClear();

    render(<FormReview caseId="case-1" people={peopleWithGender} mappingConfig={mappingConfigWithCheckbox} />);

    const checkbox = screen.getByRole('checkbox');
    expect(checkbox.checked).toBe(false); // resolved: gender is 'Female', matchValue is 'Male'

    fireEvent.click(checkbox); // user overrides to checked/true
    expect(checkbox.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => expect(fillPdf).toHaveBeenCalled());
    const [, valuesPassedToFillPdf] = fillPdf.mock.calls[0];
    expect(valuesPassedToFillPdf.PetitionerIsMale).toBe(true); // real boolean, not the string "true"
  });

  it('shows an error and re-enables the button if the PDF fetch fails', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 });

    render(<FormReview caseId="case-1" people={people} mappingConfig={mappingConfig} />);
    fireEvent.click(screen.getByRole('button', { name: /generate/i }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /generate/i })).not.toBeDisabled();
  });
});
