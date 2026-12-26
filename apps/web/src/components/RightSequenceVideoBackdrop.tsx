import { useEffect, useRef, useState } from 'react';

export const BG_VIDEO_PLAYLIST = [
  '/BGvideos/Building1.mp4',
  '/BGvideos/Building2.mp4',
  '/BGvideos/Building3.mp4',
  '/BGvideos/Building4.mp4',
  '/BGvideos/Building5.mp4',
  '/BGvideos/Building6.mp4',
  '/BGvideos/Building7.mp4',
] as const;

const PLAYBACK_SPEED = 2;

function shouldDisableMotion(): boolean {
  if (typeof window === 'undefined') return false;
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = Boolean(
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
  );
  return reducedMotion || saveData;
}

export function RightSequenceVideoBackdrop({
  playlist = BG_VIDEO_PLAYLIST,
}: {
  playlist?: readonly string[];
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [failedIndices, setFailedIndices] = useState<Set<number>>(() => new Set());
  const [motionDisabled, setMotionDisabled] = useState<boolean>(() => shouldDisableMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setMotionDisabled(shouldDisableMotion());
    mediaQuery.addEventListener?.('change', onChange);
    return () => mediaQuery.removeEventListener?.('change', onChange);
  }, []);

  const applyPlaybackSpeed = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.playbackRate !== PLAYBACK_SPEED) {
      el.playbackRate = PLAYBACK_SPEED;
    }
  };

  useEffect(() => {
    if (motionDisabled) return;
    const el = videoRef.current;
    if (!el) return;
    el.playbackRate = PLAYBACK_SPEED;
    const playPromise = el.play?.();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Ignore autoplay promise rejections in restricted environments
      });
    }
  }, [currentIndex, motionDisabled]);

  const advanceToNext = (fromIndex: number, failed: Set<number>) => {
    if (playlist.length === 0) return;
    for (let offset = 1; offset <= playlist.length; offset += 1) {
      const candidate = (fromIndex + offset) % playlist.length;
      if (!failed.has(candidate)) {
        setCurrentIndex(candidate);
        return;
      }
    }
  };

  const handleEnded = () => {
    advanceToNext(currentIndex, failedIndices);
  };

  const handleError = () => {
    const nextFailed = new Set(failedIndices);
    nextFailed.add(currentIndex);
    setFailedIndices(nextFailed);
    advanceToNext(currentIndex, nextFailed);
  };

  const allFailed = playlist.length === 0 || failedIndices.size >= playlist.length;
  const currentSrc = playlist[currentIndex];

  return (
    <div
      data-testid="right-sequence-video-backdrop"
      aria-hidden="true"
      className="pointer-events-none relative h-64 w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 sm:h-80 lg:h-[440px]"
    >
      {!motionDisabled && !allFailed && currentSrc ? (
        <video
          ref={videoRef}
          key={currentSrc}
          src={currentSrc}
          muted
          autoPlay
          playsInline
          loop={false}
          preload="metadata"
          onLoadedMetadata={applyPlaybackSpeed}
          onPlay={applyPlaybackSpeed}
          onEnded={handleEnded}
          onError={handleError}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="h-full w-full bg-zinc-900" />
      )}

      {/* Subtle solid-tone scrim for contrast without decorative gradients */}
      <div className="absolute inset-0 bg-zinc-950/20" />

      {/* Single intentional glassmorphism surface: restrained corner metadata */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-lg border border-white/10 bg-zinc-950/70 px-3 py-1.5 text-[11px] font-medium tracking-wide text-zinc-200 backdrop-blur-md">
        <span>RESIDENTIAL OPS</span>
        <span className="text-amber-300">
          {motionDisabled ? 'STATIC' : `2x · ${currentIndex + 1}/${playlist.length}`}
        </span>
      </div>
    </div>
  );
}
