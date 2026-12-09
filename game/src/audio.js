// NEON TIDE — Procedural WebAudio synthesizer (zero audio files, zero network requests).

/**
 * Create a WebAudio synth sound effects controller.
 */
export function createAudioEngine() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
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
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone({ freq = 440, endFreq = freq, duration = 0.1, type = 'sine', gain = 0.12, delay = 0 }) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const env = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gain, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env);
    env.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playFlipper() {
    playTone({ freq: 170, endFreq: 68, duration: 0.06, type: 'triangle', gain: 0.14 });
  }

  function playBumper(index = 0) {
    const base = [420, 520, 640][index % 3];
    playTone({ freq: base, endFreq: base * 1.45, duration: 0.12, type: 'sine', gain: 0.14 });
    playTone({ freq: base * 1.5, endFreq: base * 2, duration: 0.09, type: 'triangle', gain: 0.07, delay: 0.02 });
  }

  function playSlingshot() {
    playTone({ freq: 280, endFreq: 130, duration: 0.08, type: 'sawtooth', gain: 0.09 });
  }

  function playLane() {
    playTone({ freq: 660, endFreq: 880, duration: 0.11, type: 'sine', gain: 0.11 });
  }

  function playPearl() {
    playTone({ freq: 880, endFreq: 1320, duration: 0.14, type: 'triangle', gain: 0.12 });
    playTone({ freq: 1320, endFreq: 1760, duration: 0.12, type: 'sine', gain: 0.08, delay: 0.03 });
  }

  function playRampEnter() {
    playTone({ freq: 330, endFreq: 780, duration: 0.22, type: 'sine', gain: 0.1 });
  }

  function playRamp() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      playTone({ freq: f, duration: 0.14, type: 'triangle', gain: 0.11, delay: i * 0.045 });
    });
  }

  function playSkillshot() {
    [587.33, 880, 1174.66].forEach((f, i) => {
      playTone({ freq: f, duration: 0.15, type: 'sine', gain: 0.13, delay: i * 0.05 });
    });
  }

  function playJackpot() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      playTone({ freq: f, duration: 0.18, type: 'triangle', gain: 0.14, delay: i * 0.055 });
    });
  }

  function playMultiball() {
    [220, 330, 440, 660, 880].forEach((f, i) => {
      playTone({ freq: f, duration: 0.22, type: 'sawtooth', gain: 0.1, delay: i * 0.06 });
    });
  }

  function playLaunch() {
    playTone({ freq: 160, endFreq: 520, duration: 0.18, type: 'triangle', gain: 0.13 });
  }

  function playDrain() {
    playTone({ freq: 320, endFreq: 75, duration: 0.28, type: 'sine', gain: 0.14 });
  }

  function playEvent(name, detail = 0) {
    switch (name) {
      case 'flipper': playFlipper(); break;
      case 'bumper': playBumper(detail); break;
      case 'slingshot': playSlingshot(); break;
      case 'lane': playLane(); break;
      case 'pearl': playPearl(); break;
      case 'ramp_enter': playRampEnter(); break;
      case 'ramp': playRamp(); break;
      case 'skillshot':
      case 'tide_complete': playSkillshot(); break;
      case 'jackpot':
      case 'jackpot_lit': playJackpot(); break;
      case 'multiball': playMultiball(); break;
      case 'launch': playLaunch(); break;
      case 'drain': playDrain(); break;
      default: break;
    }
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return {
    unlock: ensureContext,
    playEvent,
    toggleMute,
    isMuted: () => muted,
  };
}
