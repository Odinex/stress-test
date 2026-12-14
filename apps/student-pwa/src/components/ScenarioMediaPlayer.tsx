import { useEffect, useRef, useState } from "react";
import type { MediaRef } from "@kbnp/schemas";

interface ScenarioMediaPlayerProps {
  media: MediaRef;
  paused: boolean;
  onEnded?: () => void;
}

export function ScenarioMediaPlayer({ media, paused, onEnded }: ScenarioMediaPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused || !isPlaying) {
      v.pause();
    } else {
      v.play().catch(() => setIsPlaying(false));
    }
  }, [paused, isPlaying]);

  if (media.type === "lottie") {
    return (
      <div
        role="img"
        aria-label="Анимирана сцена"
        style={{
          width: "100%",
          aspectRatio: "16/9",
          background: "#1a1a2e",
          borderRadius: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff",
        }}
      >
        Lottie анимация (placeholder)
      </div>
    );
  }

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <video
        ref={videoRef}
        src={media.src}
        muted={muted}
        playsInline
        preload="auto"
        onEnded={onEnded}
        style={{ width: "100%", borderRadius: 8, background: "#000" }}
      >
        {media.subtitles && (
          <track kind="subtitles" srcLang="bg" label="Български" src={media.subtitles} default />
        )}
      </video>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          aria-label={isPlaying ? "Пауза" : "Пусни"}
          style={{ padding: "0.5rem 1rem", cursor: "pointer" }}
        >
          {isPlaying ? "⏸ Пауза" : "▶ Пусни"}
        </button>
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? "Включи звук" : "Изключи звук"}
          style={{ padding: "0.5rem 1rem", cursor: "pointer" }}
        >
          {muted ? "🔇 Без звук" : "🔊 Със звук"}
        </button>
      </div>
    </div>
  );
}
