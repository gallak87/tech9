import { effectsVolume } from '../progression/index.js';

// The ceremony also runs without a mounted race in previews and the Trophy room.
export function createChampionAudio(settings, onPlaying, onBlocked) {
  const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  const volume = effectsVolume(settings);
  if (!Audio || !volume) return null;
  let context, worker;
  try {
    context = new Audio();
    worker = new Worker(new URL('./champion-fanfare.js', import.meta.url), {
      type: 'module',
    });
  } catch {
    void context?.close().catch(() => {});
    return null;
  }
  const master = context.createGain();
  master.gain.value = volume;
  master.connect(context.destination);
  let buffer,
    source,
    pending = false,
    disposed = false;
  function stop(restarting = false) {
    pending = false;
    if (!source) return;
    source.onended = null;
    source.stop();
    source.disconnect();
    source = null;
    if (!restarting) onPlaying(false);
  }
  function startIfReady() {
    if (!pending || disposed) return;
    onBlocked(context.state !== 'running');
    if (!buffer || context.state !== 'running') return;
    pending = false;
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(master);
    source.onended = () => stop();
    source.start();
    onPlaying(true);
  }
  function play() {
    if (disposed) return;
    stop(context.state === 'running');
    pending = true;
    // A fresh direct link can leave resume pending until a real user gesture.
    // Retry directly in the button handler without waiting on a prior promise.
    if (context.state !== 'running') void context.resume().catch(() => {});
    startIfReady();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    context.onstatechange = null;
    worker.terminate();
    void context.close().catch(() => {});
  }
  context.onstatechange = startIfReady;
  worker.onmessage = ({ data: { channels, rate } }) => {
    worker.terminate();
    if (disposed) return;
    buffer = context.createBuffer(channels.length, channels[0].length, rate);
    channels.forEach((channel, i) => buffer.copyToChannel(channel, i));
    startIfReady();
  };
  worker.onerror = () => {
    onBlocked(false);
    dispose();
  };
  return { play, stop, dispose };
}
