import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RightSequenceVideoBackdrop } from './RightSequenceVideoBackdrop.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('RightSequenceVideoBackdrop', () => {
  it('plays sequential clips at 2x speed and skips errored clips', () => {
    const { container } = render(
      <RightSequenceVideoBackdrop
        playlist={['/BGvideos/Building1.mp4', '/BGvideos/Building2.mp4', '/BGvideos/Building3.mp4']}
      />,
    );

    const getVideo = () => container.querySelector('video') as HTMLVideoElement;
    expect(getVideo()).toBeInTheDocument();
    expect(getVideo().getAttribute('src')).toBe('/BGvideos/Building1.mp4');
    expect(getVideo().muted).toBe(true);
    expect(getVideo().playsInline).toBe(true);
    expect(getVideo().getAttribute('preload')).toBe('metadata');

    fireEvent.loadedMetadata(getVideo());
    expect(getVideo().playbackRate).toBe(2);

    fireEvent.ended(getVideo());
    expect(getVideo().getAttribute('src')).toBe('/BGvideos/Building2.mp4');

    fireEvent.error(getVideo());
    expect(getVideo().getAttribute('src')).toBe('/BGvideos/Building3.mp4');
  });

  it('hides video playback when prefers-reduced-motion is enabled', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    const { container } = render(<RightSequenceVideoBackdrop />);
    expect(screen.getByTestId('right-sequence-video-backdrop')).toBeInTheDocument();
    expect(container.querySelector('video')).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
