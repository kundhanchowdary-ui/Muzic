/// <reference types="vite/client" />
declare const __APP_VERSION__: string;

interface Window {
  MuzicNative?: {
    updatePlayback: (
      title: string,
      artist: string,
      artwork: string,
      isPlaying: boolean,
      durationMs: number,
      positionMs: number,
    ) => void;
    clearPlayback: () => void;
  };
  __muzicMediaCmd?: (cmd: string) => void;
}
