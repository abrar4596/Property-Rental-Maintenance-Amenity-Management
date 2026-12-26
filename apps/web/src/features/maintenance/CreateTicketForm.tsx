import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  TICKET_CATEGORY,
  TICKET_PRIORITY,
  createTicketSchema,
  type TicketCategory,
  type TicketDto,
  type TicketPhotoDto,
  type TicketPriority,
  type UploadSignatureDto,
} from '@property-ops/shared';
import { ApiClientError, apiFetch } from '../../api/client.js';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function CreateTicketForm({ onCreated }: { onCreated?: (ticket: TicketDto) => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory>(TICKET_CATEGORY.PLUMBING);
  const [priority, setPriority] = useState<TicketPriority>(TICKET_PRIORITY.MEDIUM);
  const [photos, setPhotos] = useState<TicketPhotoDto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: {
      title: string;
      description: string;
      category: TicketCategory;
      priority: TicketPriority;
      photos: TicketPhotoDto[];
    }) =>
      apiFetch<{ data: { ticket: TicketDto } }>('/tickets', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      setTitle('');
      setDescription('');
      setCategory(TICKET_CATEGORY.PLUMBING);
      setPriority(TICKET_PRIORITY.MEDIUM);
      setPhotos([]);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['tickets'] });
      onCreated?.(res.data.ticket);
    },
    onError: (err) => {
      // Preserve all form fields & photos on failure
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to submit ticket. Please retry.',
      );
    },
  });

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    if (photos.length + files.length > 3) {
      setError('You can attach at most 3 photos per ticket.');
      return;
    }

    for (const file of files) {
      if (!ALLOWED_MIME.has(file.type)) {
        setError('Only JPEG, PNG, and WebP images are allowed.');
        return;
      }
      if (file.size > MAX_BYTES) {
        setError('Each photo must be 5 MB or smaller.');
        return;
      }
    }

    setUploading(true);
    try {
      const sigRes = await apiFetch<{ data: UploadSignatureDto }>('/tickets/upload-signature');
      const sig = sigRes.data;

      const uploaded: TicketPhotoDto[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('api_key', sig.apiKey);
        formData.append('timestamp', String(sig.timestamp));
        formData.append('signature', sig.signature);
        formData.append('folder', sig.folder);
        formData.append('allowed_formats', sig.allowedFormats.join(','));

        const cloudRes = await fetch(
          `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
          { method: 'POST', body: formData },
        );

        if (!cloudRes.ok) {
          throw new Error('Photo upload failed. Your form details have been preserved.');
        }

        const cloudJson = (await cloudRes.json()) as {
          secure_url: string;
          public_id: string;
        };
        uploaded.push({ url: cloudJson.secure_url, publicId: cloudJson.public_id });
      }

      setPhotos((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Photo upload failed. Your form details have been preserved.',
      );
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = createTicketSchema.safeParse({
      title,
      description,
      category,
      priority,
      photos,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check the form fields.');
      return;
    }
    createMutation.mutate(parsed.data);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-900/70 bg-red-950/60 px-3 py-2 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      <div>
        <label htmlFor="ticket-title" className="block text-sm font-medium text-zinc-200">
          Title
        </label>
        <input
          id="ticket-title"
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Kitchen sink leaking"
          className="mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="ticket-category" className="block text-sm font-medium text-zinc-200">
            Category
          </label>
          <select
            id="ticket-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as TicketCategory)}
            className="mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
          >
            {Object.values(TICKET_CATEGORY).map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="ticket-priority" className="block text-sm font-medium text-zinc-200">
            Priority
          </label>
          <select
            id="ticket-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TicketPriority)}
            className="mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
          >
            {Object.values(TICKET_PRIORITY).map((prio) => (
              <option key={prio} value={prio}>
                {prio}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="ticket-description" className="block text-sm font-medium text-zinc-200">
          Description
        </label>
        <textarea
          id="ticket-description"
          rows={3}
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the issue and location..."
          className="mt-1 block w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-300"
        />
      </div>

      <div>
        <label htmlFor="ticket-photos" className="block text-sm font-medium text-zinc-200">
          Photos (up to 3, max 5 MB each, JPEG/PNG/WebP)
        </label>
        <input
          id="ticket-photos"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={uploading || photos.length >= 3}
          onChange={(e) => void handleFileChange(e)}
          className="mt-1 block w-full text-xs text-zinc-400 file:mr-3 file:rounded-md file:border file:border-zinc-700 file:bg-zinc-900 file:px-3 file:py-1 file:text-xs file:font-medium file:text-zinc-200"
        />
        {uploading && <p className="mt-1 text-xs text-zinc-400">Uploading photo...</p>}
        {photos.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {photos.map((photo, idx) => (
              <div
                key={photo.publicId}
                className="relative rounded border border-zinc-800 bg-zinc-950 p-1"
              >
                <img
                  src={photo.url}
                  alt={`Attachment ${idx + 1}`}
                  className="h-16 w-16 rounded object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPhotos((prev) => prev.filter((p) => p.publicId !== photo.publicId))
                  }
                  className="mt-1 block w-full text-center text-[11px] text-red-400 underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={uploading || createMutation.isPending}
        className="w-full rounded-lg bg-amber-300 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:opacity-50 sm:w-auto"
      >
        {createMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
      </button>
    </form>
  );
}
