/**
 * Confetti burst + satisfying completion sound.
 * Uses Web Audio API for the sound (no asset files needed) and
 * DOM-based confetti pieces (no external library).
 */

export function playCompletionSound(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (start: number, freq: number, duration: number, type: OscillatorType = 'sine', vol = 0.15) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(vol, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.05);
    };

    // Ascending arpeggio: C5 → E5 → G5 → C6
    playNote(0, 523.25, 0.18, 'triangle', 0.14);
    playNote(0.12, 659.25, 0.18, 'triangle', 0.14);
    playNote(0.24, 783.99, 0.18, 'triangle', 0.14);
    playNote(0.36, 1046.5, 0.4, 'triangle', 0.18);
    // Sparkle on top
    playNote(0.42, 1568, 0.25, 'sine', 0.08);

    window.setTimeout(() => ctx.close(), 1200);
  } catch {
    // Audio unavailable — confetti still plays.
  }
}

const CONFETTI_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

export function fireConfetti(): void {
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;';
  document.body.appendChild(container);

  const count = 60;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('div');
    const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    const size = 6 + Math.random() * 8;
    const isCircle = Math.random() > 0.5;
    piece.style.cssText = `position:absolute;width:${size}px;height:${size}px;background:${color};${isCircle ? 'border-radius:50%;' : 'border-radius:2px;'}top:-20px;opacity:1;`;

    const startX = Math.random() * 100;
    const endX = startX + (Math.random() - 0.5) * 40;
    const endY = 100 + Math.random() * 20;
    const rotation = Math.random() * 720 - 360;
    const duration = 1500 + Math.random() * 1000;
    const delay = Math.random() * 200;

    piece.style.left = `${startX}vw`;
    piece.animate(
      [
        { transform: `translate(0, 0) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${(endX - startX)}vw, ${endY}vh) rotate(${rotation}deg)`, opacity: 0 },
      ],
      { duration, delay, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)', fill: 'forwards' }
    );
    container.appendChild(piece);
  }

  window.setTimeout(() => container.remove(), 3000);
}

export function celebrate(): void {
  playCompletionSound();
  fireConfetti();
}
