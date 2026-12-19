/**
 * Clean y-axis ticks from 0 (or a floor) to a round top, about four steps. `unit` is the smallest amount the axis label
 * can show (1 bird, 100 cents, 0.1 kg): every step is a whole number of units, so labels never repeat ("1, 1, 1, 0, 0")
 * and never round to a different number than the line they sit on (2.5 labelled "3").
 * @param {number} min
 * @param {number} max
 * @param {number} [unit]
 * @param {number} [count]
 * @returns {number[]}
 */
export function niceTicks(min, max, unit = 0, count = 4) {
  if (!(max > min)) max = min + (unit || 1);
  const raw = Math.max((max - min) / count, unit);
  const mag = 10 ** Math.floor(Math.log10(raw) + 1e-9);
  const whole = (/** @type {number} */ s) => !unit || Math.abs(s / unit - Math.round(s / unit)) < 1e-6;
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * (1 - 1e-9) && whole(s)) ?? raw;
  const lo = Math.floor(min / step) * step;
  const ticks = [];
  for (let v = lo; v <= max + step * 0.999; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}
