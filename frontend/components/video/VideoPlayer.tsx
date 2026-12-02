"use client";

import Hls from "hls.js";
import { useEffect, useRef, useState } from "react";
import {
  FiAlertCircle,
  FiCheck,
  FiMaximize,
  FiMinimize,
  FiPause,
  FiPlay,
  FiSettings,
  FiVolume2,
  FiVolumeX,
} from "react-icons/fi";
import { formatDuration } from "@/lib/utils/format";

interface VideoPlayerProps {
  src: string | null;
  poster?: string | null;
  title: string;
}

interface Quality {
  /** Index of the level inside hls.js */
  index: number;
  height: number;
}

const AUTO = -1;

const iconButtonClassName =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-lg text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-accent";

export function VideoPlayer({ src, poster, title }: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [hasError, setHasError] = useState(false);
  const [qualities, setQualities] = useState<Quality[]>([]);
  const [selected, setSelected] = useState(AUTO);
  const [playingIndex, setPlayingIndex] = useState(AUTO);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    // Prefer hls.js: it gives us the quality list. Many browsers (Chrome included)
    // can now play HLS natively, so checking that first would skip hls.js.
    if (!Hls.isSupported()) {
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = src;
        return () => video.removeAttribute("src");
      }
      setHasError(true);
      return;
    }

    const hls = new Hls();
    hlsRef.current = hls;

    hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
      // highest quality first, like the menu on YouTube
      setQualities(
        data.levels
          .map((level, index) => ({ index, height: level.height }))
          .sort((a, b) => b.height - a.height),
      );
    });
    // in Auto mode this tells us which quality is playing right now
    hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
      setPlayingIndex(data.level);
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) setHasError(true);
    });

    hls.loadSource(src);
    hls.attachMedia(video);

    return () => {
      hls.destroy();
      hlsRef.current = null;
    };
  }, [src]);

  useEffect(() => {
    const onChange = () =>
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  }

  function seek(time: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = time;
    setCurrentTime(time);
  }

  function toggleMute() {
    const video = videoRef.current;
    if (video) video.muted = !video.muted;
  }

  function changeVolume(value: number) {
    const video = videoRef.current;
    if (!video) return;
    video.volume = value;
    video.muted = value === 0;
  }

  function toggleFullscreen() {
    const container = containerRef.current;
    const video = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (container?.requestFullscreen) {
      container.requestFullscreen().catch(() => {});
    } else {
      // iPhones can only make the video element itself fullscreen
      video?.webkitEnterFullscreen?.();
    }
  }

  function selectQuality(index: number) {
    // -1 gives control back to adaptive streaming
    if (hlsRef.current) hlsRef.current.currentLevel = index;
    setSelected(index);
    setIsMenuOpen(false);
  }

  const playingHeight = qualities.find(
    (quality) => quality.index === playingIndex,
  )?.height;
  const selectedHeight = qualities.find(
    (quality) => quality.index === selected,
  )?.height;
  const qualityLabel =
    selected === AUTO
      ? playingHeight
        ? `Auto (${playingHeight}p)`
        : "Auto"
      : `${selectedHeight}p`;

  const showControls = Boolean(src) && !hasError;

  return (
    <div
      ref={containerRef}
      className="group relative aspect-video overflow-hidden rounded-xl bg-black [&:fullscreen]:rounded-none"
      onKeyDown={(event) => {
        if (event.key === "Escape") setIsMenuOpen(false);
      }}
    >
      <video
        ref={videoRef}
        playsInline
        poster={poster ?? undefined}
        aria-label={title}
        className="h-full w-full"
        onClick={togglePlay}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onDurationChange={(event) => {
          const { duration } = event.currentTarget;
          setDuration(Number.isFinite(duration) ? duration : 0);
        }}
        onVolumeChange={(event) => {
          setIsMuted(event.currentTarget.muted);
          setVolume(event.currentTarget.volume);
        }}
      />

      {showControls && !isPlaying && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-black/60 text-3xl text-white">
            <FiPlay aria-hidden className="ml-1" />
          </span>
        </div>
      )}

      {showControls && (
        <div
          className={`absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent px-2 pt-8 pb-1.5 transition-opacity sm:px-3 ${
            isPlaying && !isMenuOpen
              ? "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
              : "opacity-100"
          }`}
        >
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Seek"
            className="mb-1 block h-4 w-full cursor-pointer accent-accent"
          />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause" : "Play"}
              className={iconButtonClassName}
            >
              {isPlaying ? <FiPause aria-hidden /> : <FiPlay aria-hidden />}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? "Unmute" : "Mute"}
              className={iconButtonClassName}
            >
              {isMuted || volume === 0 ? (
                <FiVolumeX aria-hidden />
              ) : (
                <FiVolume2 aria-hidden />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(event) => changeVolume(Number(event.target.value))}
              aria-label="Volume"
              className="hidden h-4 w-20 cursor-pointer accent-accent sm:block"
            />

            <span className="ml-1 text-xs whitespace-nowrap text-white tabular-nums">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>

            <div className="ml-auto flex items-center gap-1">
              {qualities.length > 1 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsMenuOpen((open) => !open)}
                    aria-haspopup="menu"
                    aria-expanded={isMenuOpen}
                    aria-label={`Settings, quality ${qualityLabel}`}
                    className={`${iconButtonClassName} ${isMenuOpen ? "bg-white/20" : ""}`}
                  >
                    <FiSettings aria-hidden />
                  </button>

                  {isMenuOpen && (
                    <ul
                      role="menu"
                      aria-label="Quality"
                      className="absolute right-0 bottom-full z-10 mb-2 min-w-36 overflow-hidden rounded-lg bg-black/90 py-1 text-sm text-white backdrop-blur"
                    >
                      <li
                        role="presentation"
                        className="px-3 py-1 text-xs text-white/60"
                      >
                        Quality
                      </li>
                      {[{ index: AUTO, height: 0 }, ...qualities].map(
                        (quality) => (
                          <li key={quality.index} role="none">
                            <button
                              type="button"
                              role="menuitemradio"
                              aria-checked={selected === quality.index}
                              onClick={() => selectQuality(quality.index)}
                              className="flex w-full items-center justify-between gap-4 px-3 py-1.5 text-left hover:bg-white/15"
                            >
                              {quality.index === AUTO
                                ? playingHeight && selected === AUTO
                                  ? `Auto (${playingHeight}p)`
                                  : "Auto"
                                : `${quality.height}p`}
                              {selected === quality.index && (
                                <FiCheck aria-hidden />
                              )}
                            </button>
                          </li>
                        ),
                      )}
                    </ul>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                className={iconButtonClassName}
              >
                {isFullscreen ? (
                  <FiMinimize aria-hidden />
                ) : (
                  <FiMaximize aria-hidden />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {(!src || hasError) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-900 px-4 text-center text-zinc-400">
          {hasError ? (
            <FiAlertCircle aria-hidden className="text-4xl" />
          ) : (
            <FiPlay aria-hidden className="text-4xl" />
          )}
          <p className="text-sm">
            {hasError ? "This video could not be played" : "No video source yet"}
          </p>
        </div>
      )}
    </div>
  );
}
