/** Exact solution of x'' + 2*w*x' + w²*(x - target) = 0 for a constant target. */
export function stepSpring({ value, velocity }, target, frequencyHz, dtSeconds) {
  if (![value, velocity, target, frequencyHz, dtSeconds].every(Number.isFinite) ||
      frequencyHz <= 0 || dtSeconds < 0) throw new RangeError("Invalid spring parameters");
  if (dtSeconds === 0) return { value, velocity };
  const omega = 2 * Math.PI * frequencyHz;
  const decay = Math.exp(-omega * dtSeconds);
  if (decay === 0) return { value: target, velocity: 0 };
  const offset = value - target;
  const slope = velocity + omega * offset;
  return {
    value: target + (offset + slope * dtSeconds) * decay,
    velocity: (velocity - omega * slope * dtSeconds) * decay,
  };
}

/** A gesture survives briefly until a legal update consumes it or the window expires. */
export function createInputBuffer(windowSeconds = 0.1) {
  if (!Number.isFinite(windowSeconds) || windowSeconds < 0) throw new RangeError("Invalid input window");
  let pressedAt = null;
  return {
    press(nowSeconds) {
      if (!Number.isFinite(nowSeconds)) throw new RangeError("Invalid input time");
      pressedAt = nowSeconds;
    },
    consume(nowSeconds) {
      if (!Number.isFinite(nowSeconds)) throw new RangeError("Invalid input time");
      const active = pressedAt !== null && nowSeconds >= pressedAt && nowSeconds <= pressedAt + windowSeconds;
      pressedAt = null;
      return active;
    },
    clear() { pressedAt = null; },
  };
}

/** Returns the simulation time left in a real-time update after freezing on impact. */
export function createHitstop(maxSeconds = 0.09) {
  if (!Number.isFinite(maxSeconds) || maxSeconds < 0) throw new RangeError("Invalid hitstop limit");
  let remaining = 0;
  return {
    request(seconds) {
      if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError("Invalid hitstop");
      remaining = Math.min(maxSeconds, Math.max(seconds, remaining));
    },
    advance(dtSeconds) {
      if (!Number.isFinite(dtSeconds) || dtSeconds < 0) throw new RangeError("Invalid time step");
      const consumed = Math.min(dtSeconds, remaining);
      remaining -= consumed;
      return dtSeconds - consumed;
    },
    clear() { remaining = 0; },
  };
}

export function shakeAmplitude(trauma, maxPixels, reducedMotion = false) {
  if (!Number.isFinite(trauma) || !Number.isFinite(maxPixels) || maxPixels < 0) throw new RangeError("Invalid shake");
  return reducedMotion ? 0 : maxPixels * Math.max(0, Math.min(1, trauma)) ** 2;
}
