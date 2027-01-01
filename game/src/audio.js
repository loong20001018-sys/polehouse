// Lightweight procedural Web Audio cues (zero external assets, safe no-op in Node/headless).

export function createAudio(enabled = true) {
  let ctx = null;
  let muted = !enabled;

  function ensure() {
    if (muted || typeof window === 'undefined') return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freqStart, freqEnd, duration, type, gainPeak) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    playLaunch() {
      tone(150, 95, 0.16, 'triangle', 0.09);
    },
    playHit() {
      tone(520, 180, 0.09, 'sine', 0.13);
    },
    playFlip() {
      tone(280, 740, 0.18, 'sawtooth', 0.08);
      tone(620, 320, 0.22, 'triangle', 0.07);
    },
    playScore(positive) {
      if (positive) {
        tone(440, 660, 0.18, 'triangle', 0.09);
      } else {
        tone(310, 220, 0.22, 'sine', 0.07);
      }
    },
    playClick() {
      tone(520, 640, 0.05, 'sine', 0.05);
    },
    setMuted(flag) {
      muted = !!flag;
    },
  };
}
