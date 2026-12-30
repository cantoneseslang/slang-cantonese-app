const cache = new Map<string, Promise<string>>();

export function dictionarySpeech(hanzi: string, meaningHint: string) {
  const key = `${hanzi}\n${meaningHint}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const pending = fetch("/api/generate-speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: hanzi, meaningHint }),
  }).then(async (response) => {
    if (!response.ok) throw new Error("音声を作れませんでした");
    const data = await response.json();
    if (!data.audioContent) throw new Error("音声を作れませんでした");
    return `data:audio/mp3;base64,${data.audioContent}`;
  });
  cache.set(key, pending);
  pending.catch(() => cache.delete(key));
  return pending;
}

export function playDictionaryAudio(audio: HTMLAudioElement, src: string) {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  };
  audio.pause();
  audio.oncanplaythrough = start;
  audio.onerror = () => {
    audio.oncanplaythrough = null;
  };
  audio.src = src;
  try {
    audio.load();
  } catch {
    start();
  }
}
