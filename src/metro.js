let ac, timer, next = 0, beat = 0; export const metro = { on: false, bpm: 90, beats: 4, cb: null };
export function start() {
  ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); metro.on = true; beat = 0; next = ac.currentTime + .1; clearInterval(timer);
  timer = setInterval(() => {
    if (next < ac.currentTime - .5) next = ac.currentTime + .05;
    while (next < ac.currentTime + .15) {
      const o = ac.createOscillator(), g = ac.createGain(), b = beat; o.frequency.value = b === 0 ? 1500 : 950; g.gain.setValueAtTime(.6, next); g.gain.exponentialRampToValueAtTime(.001, next + .06);
      o.connect(g).connect(ac.destination); o.start(next); o.stop(next + .07); setTimeout(() => metro.on && metro.cb?.(b), Math.max(0, (next - ac.currentTime) * 1000));
      next += 60 / metro.bpm; beat = (beat + 1) % metro.beats;
    }
  }, 40);
}
export function stop() { metro.on = false; clearInterval(timer); metro.cb?.(-1); }
