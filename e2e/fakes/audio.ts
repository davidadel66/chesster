import type { Page } from '@playwright/test';
import type { SoundName } from '../../src/sound/synth';

// Board sound in e2e (ui-ux 13, 14): a fake AudioContext (always running, its nodes no-ops) stands in for Web Audio;
// every play that starts tells the window (`chesster:sound`), and the fake keeps each in `window.__sounds`.

/** The fake Web Audio, and the record of what played (and how many contexts were made). */
export async function installFakeAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const g = globalThis as unknown as Record<string, unknown> & { addEventListener(type: string, fn: (e: { detail: unknown }) => void): void };
    const heard: unknown[] = [];
    g.__sounds = heard;
    g.__audioContexts = 0;
    g.addEventListener('chesster:sound', (e) => heard.push(e.detail));
    class Node {
      connect<T>(next: T): T {
        return next;
      }
      disconnect(): void {}
    }
    class Gain extends Node {
      gain = { value: 1, setValueAtTime(v: number) { this.value = v; } };
    }
    class Source extends Node {
      buffer: unknown = null;
      onended: (() => void) | null = null;
      start(): void {}
      stop(): void {}
    }
    class Buffer {
      numberOfChannels: number;
      length: number;
      sampleRate: number;
      constructor(channels: number, length: number, rate: number) {
        this.numberOfChannels = channels;
        this.length = length;
        this.sampleRate = rate;
      }
      copyToChannel(): void {}
      getChannelData(): Float32Array {
        return new Float32Array(this.length);
      }
    }
    class FakeAudioContext {
      state = 'running';
      sampleRate = 48_000;
      currentTime = 0;
      destination = new Node();
      constructor() {
        (g.__audioContexts as number)++;
      }
      resume(): Promise<void> {
        return Promise.resolve();
      }
      close(): Promise<void> {
        this.state = 'closed';
        return Promise.resolve();
      }
      createBuffer(channels: number, length: number, rate: number): Buffer {
        return new Buffer(channels, length, rate);
      }
      createBufferSource(): Source {
        return new Source();
      }
      createGain(): Gain {
        return new Gain();
      }
    }
    class FakeOfflineAudioContext extends FakeAudioContext {
      startRendering(): Promise<Buffer> {
        return Promise.resolve(new Buffer(1, 0, this.sampleRate));
      }
    }
    g.AudioContext = FakeAudioContext;
    g.OfflineAudioContext = FakeOfflineAudioContext;
  });
}

/** A sound that played: its name, gain and delay (`SoundEventDetail`). */
export interface Heard {
  name: SoundName;
  gain: number;
  delayMs: number;
}

/** What has played so far, in order. */
export const heardSounds = (page: Page): Promise<Heard[]> => page.evaluate(() => (globalThis as unknown as { __sounds: Heard[] }).__sounds.slice());
