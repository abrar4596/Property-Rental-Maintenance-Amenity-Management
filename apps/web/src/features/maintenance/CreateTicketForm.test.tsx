import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CreateTicketForm } from './CreateTicketForm.js';

describe('CreateTicketForm', () => {
  it('preserves form data when photo upload fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({
          error: { code: 'SERVICE_UNAVAILABLE', message: 'Cloudinary not configured' },
        }),
      }),
    );

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <CreateTicketForm />
      </QueryClientProvider>,
    );

    const titleInput = screen.getByLabelText('Title') as HTMLInputElement;
    const descInput = screen.getByLabelText('Description') as HTMLTextAreaElement;
    const fileInput = screen.getByLabelText(/Photos/i) as HTMLInputElement;

    fireEvent.change(titleInput, { target: { value: 'Broken AC unit' } });
    fireEvent.change(descInput, { target: { value: 'AC is blowing warm air in bedroom.' } });

    const file = new File(['dummy'], 'ac.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Cloudinary not configured');
    expect(titleInput.value).toBe('Broken AC unit');
    expect(descInput.value).toBe('AC is blowing warm air in bedroom.');

    vi.unstubAllGlobals();
  });
});
