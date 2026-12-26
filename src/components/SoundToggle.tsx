"use client";

import { useSyncExternalStore } from "react";
import { isMuted, onMutedChange, playSound, setMuted } from "@/lib/sound";
import { Icon } from "./ui";

export function SoundToggle() {
  const muted = useSyncExternalStore(onMutedChange, isMuted, () => false);
  return (
    <button
      type="button"
      className="sound"
      aria-label="Sound"
      aria-pressed={!muted}
      title={muted ? "Turn sound on" : "Turn sound off"}
      onClick={() => {
        setMuted(!muted);
        if (muted) playSound("submit");
      }}
    >
      <Icon name={muted ? "soundOff" : "soundOn"} />
    </button>
  );
}
