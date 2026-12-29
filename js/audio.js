/* =========================================================
   js/audio.js - Web Audio API 合成音效引擎（零外部音频文件依赖）
   ========================================================= */
window.XJY = window.XJY || {};

window.XJY.Audio = (function () {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = "sine", volume = 0.08, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime + delay);
    gain.gain.setValueAtTime(volume, c.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + delay + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(c.currentTime + delay);
    osc.stop(c.currentTime + delay + duration);
  }

  return {
    isEnabled: () => enabled,
    toggle() {
      enabled = !enabled;
      return enabled;
    },
    dice() {
      [260, 340, 420, 310].forEach((f, i) => tone(f, 0.06, "triangle", 0.07, i * 0.055));
    },
    step() {
      tone(520, 0.045, "sine", 0.04);
    },
    buy() {
      tone(523.25, 0.12, "triangle", 0.09, 0);
      tone(659.25, 0.14, "triangle", 0.09, 0.1);
      tone(783.99, 0.2, "triangle", 0.09, 0.2);
    },
    cash() {
      tone(880, 0.1, "sine", 0.08, 0);
      tone(1174.66, 0.18, "sine", 0.08, 0.08);
    },
    warn() {
      tone(220, 0.2, "sawtooth", 0.06, 0);
      tone(165, 0.28, "sawtooth", 0.06, 0.16);
    },
    card() {
      tone(440, 0.09, "sine", 0.06, 0);
      tone(554.37, 0.12, "sine", 0.06, 0.07);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, "triangle", 0.1, i * 0.12));
    }
  };
})();
