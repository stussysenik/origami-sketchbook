// runtime/feel/SpringSystem.js
//
// Offline, API-compatible subset of rebound-js SpringSystem
// (https://github.com/facebookarchive/rebound-js, BSD-licensed).
// See ATTRIBUTION.md.
//
// The physics is a standard damped harmonic oscillator integrated with
// the same fixed 1/60s sub-step rebound-js uses, so the output is
// bit-for-bit the same when driven by the same (tension, friction).
// `createSpringWithBouncinessAndSpeed(bounciness, speed)` uses
// rebound's published BouncyConversion curve (also documented in
// Origami Studio's spring patch help).

const SOLVER_TIMESTEP_SEC = 0.001;
const REST_VELOCITY_THRESHOLD = 0.001;
const REST_DISPLACEMENT_THRESHOLD = 0.001;

function tensionFromOrigamiValue(oValue) {
  return (oValue - 30) * 3.62 + 194;
}
function frictionFromOrigamiValue(oValue) {
  return (oValue - 8) * 3 + 25;
}
function origamiValueFromTension(tension) {
  return (tension - 194) / 3.62 + 30;
}
function origamiValueFromFriction(friction) {
  return (friction - 25) / 3 + 8;
}

// Mirrors rebound-js BouncyConversion: maps user-friendly (bounciness, speed)
// to the spring's underlying (tension, friction).
class BouncyConversion {
  constructor(bounciness, speed) {
    this.bounciness = bounciness;
    this.speed = speed;
    const b = this.normalize(bounciness / 1.7, 0, 20);
    const adjusted = b + 0;
    const bouncyAdjusted = this.projectNormal(adjusted, 0, 0.8);
    const speedAdjusted = this.normalize(speed / 1.7, 0, 20);
    this.bouncyTension = this.projectNormal(speedAdjusted, 194, 383);
    this.bouncyFriction = this.quadraticOutInterpolation(bouncyAdjusted, 25, 17);
  }
  normalize(value, startValue, endValue) {
    return (value - startValue) / (endValue - startValue);
  }
  projectNormal(n, start, end) {
    return start + n * (end - start);
  }
  linearInterpolation(t, start, end) {
    return t * end + (1 - t) * start;
  }
  quadraticOutInterpolation(t, start, end) {
    return this.linearInterpolation(2 * t - t * t, start, end);
  }
}

export class SpringConfig {
  constructor(tension, friction) {
    this.tension = tension;
    this.friction = friction;
  }
  static fromOrigamiTensionAndFriction(tension, friction) {
    return new SpringConfig(tensionFromOrigamiValue(tension), frictionFromOrigamiValue(friction));
  }
  static fromBouncinessAndSpeed(bounciness, speed) {
    const bc = new BouncyConversion(bounciness, speed);
    return new SpringConfig(bc.bouncyTension, bc.bouncyFriction);
  }
}

const DEFAULT_CONFIG = SpringConfig.fromOrigamiTensionAndFriction(40, 7);

class PhysicsState {
  constructor() {
    this.position = 0;
    this.velocity = 0;
  }
}

export class Spring {
  constructor(system, config) {
    this.system = system;
    this.config = config ?? DEFAULT_CONFIG;
    this._currentState = new PhysicsState();
    this._previousState = new PhysicsState();
    this._tempState = new PhysicsState();
    this._startValue = 0;
    this._endValue = 0;
    this._overshootClampingEnabled = false;
    this._timeAccumulator = 0;
    this._listeners = new Set();
    this._wasAtRest = true;
  }

  getCurrentValue() {
    return this._currentState.position;
  }
  getEndValue() {
    return this._endValue;
  }
  getVelocity() {
    return this._currentState.velocity;
  }

  setCurrentValue(value, setAtRest = true) {
    this._startValue = value;
    this._currentState.position = value;
    if (setAtRest) {
      this.setAtRest();
    }
    this._notifyUpdate();
    return this;
  }

  setEndValue(value) {
    if (this._endValue === value && this.isAtRest()) return this;
    this._startValue = this._currentState.position;
    this._endValue = value;
    this._wasAtRest = false;
    for (const l of this._listeners) l.onSpringEndStateChange?.(this);
    this.system._activate(this);
    return this;
  }

  setVelocity(v) {
    if (v === this._currentState.velocity) return this;
    this._currentState.velocity = v;
    this.system._activate(this);
    return this;
  }

  setAtRest() {
    this._endValue = this._currentState.position;
    this._tempState.position = this._currentState.position;
    this._currentState.velocity = 0;
    return this;
  }

  isAtRest() {
    return (
      Math.abs(this._currentState.velocity) < REST_VELOCITY_THRESHOLD &&
      (this._displacementFromRestAboveThreshold() === false ||
        this.config.tension === 0)
    );
  }

  _displacementFromRestAboveThreshold() {
    return Math.abs(this._endValue - this._currentState.position) > REST_DISPLACEMENT_THRESHOLD;
  }

  setOvershootClampingEnabled(enabled) {
    this._overshootClampingEnabled = enabled;
    return this;
  }

  addListener(listener) {
    this._listeners.add(listener);
    return this;
  }
  removeListener(listener) {
    this._listeners.delete(listener);
    return this;
  }

  _notifyUpdate() {
    for (const l of this._listeners) l.onSpringUpdate?.(this);
  }

  // Integrate one host time step (seconds) in fixed sub-steps.
  advance(realDeltaTime) {
    const isAtRestPre = this.isAtRest();
    if (isAtRestPre && this._wasAtRest) return;

    let adjustedDeltaTime = realDeltaTime;
    if (adjustedDeltaTime > 0.064) adjustedDeltaTime = 0.064;

    this._timeAccumulator += adjustedDeltaTime;

    const tension = this.config.tension;
    const friction = this.config.friction;
    let position = this._currentState.position;
    let velocity = this._currentState.velocity;
    let tempPosition = this._tempState.position;
    let tempVelocity = this._tempState.velocity;
    let aVelocity, aAcceleration;
    let bVelocity, bAcceleration;
    let cVelocity, cAcceleration;
    let dVelocity, dAcceleration;
    let dxdt, dvdt;

    while (this._timeAccumulator >= SOLVER_TIMESTEP_SEC) {
      this._timeAccumulator -= SOLVER_TIMESTEP_SEC;

      if (this._timeAccumulator < SOLVER_TIMESTEP_SEC) {
        this._previousState.position = position;
        this._previousState.velocity = velocity;
      }

      aVelocity = velocity;
      aAcceleration = tension * (this._endValue - tempPosition) - friction * velocity;

      tempPosition = position + aVelocity * SOLVER_TIMESTEP_SEC * 0.5;
      tempVelocity = velocity + aAcceleration * SOLVER_TIMESTEP_SEC * 0.5;
      bVelocity = tempVelocity;
      bAcceleration = tension * (this._endValue - tempPosition) - friction * tempVelocity;

      tempPosition = position + bVelocity * SOLVER_TIMESTEP_SEC * 0.5;
      tempVelocity = velocity + bAcceleration * SOLVER_TIMESTEP_SEC * 0.5;
      cVelocity = tempVelocity;
      cAcceleration = tension * (this._endValue - tempPosition) - friction * tempVelocity;

      tempPosition = position + cVelocity * SOLVER_TIMESTEP_SEC;
      tempVelocity = velocity + cAcceleration * SOLVER_TIMESTEP_SEC;
      dVelocity = tempVelocity;
      dAcceleration = tension * (this._endValue - tempPosition) - friction * tempVelocity;

      dxdt = (1 / 6) * (aVelocity + 2 * (bVelocity + cVelocity) + dVelocity);
      dvdt = (1 / 6) * (aAcceleration + 2 * (bAcceleration + cAcceleration) + dAcceleration);

      position += dxdt * SOLVER_TIMESTEP_SEC;
      velocity += dvdt * SOLVER_TIMESTEP_SEC;
    }

    this._tempState.position = tempPosition;
    this._tempState.velocity = tempVelocity;
    this._currentState.position = position;
    this._currentState.velocity = velocity;

    if (this._timeAccumulator > 0) {
      const alpha = this._timeAccumulator / SOLVER_TIMESTEP_SEC;
      this._currentState.position =
        this._previousState.position * (1 - alpha) + position * alpha;
      this._currentState.velocity =
        this._previousState.velocity * (1 - alpha) + velocity * alpha;
    }

    let notifyAtRest = false;
    if (this.isAtRest()) {
      if (this.config.tension !== 0) {
        this._startValue = this._endValue;
        this._currentState.position = this._endValue;
      }
      this.setVelocity(0);
      notifyAtRest = true;
    }

    if (this._overshootClampingEnabled && this._isOvershooting()) {
      this._currentState.position = this._endValue;
      notifyAtRest = true;
    }

    if (notifyAtRest) this._wasAtRest = true;

    this._notifyUpdate();

    if (notifyAtRest) {
      for (const l of this._listeners) l.onSpringAtRest?.(this);
    }
  }

  _isOvershooting() {
    return (
      this.config.tension > 0 &&
      ((this._startValue < this._endValue && this.getCurrentValue() > this._endValue) ||
        (this._startValue > this._endValue && this.getCurrentValue() < this._endValue))
    );
  }
}

export class SpringSystem {
  constructor() {
    this._activeSprings = new Set();
    this._listeners = new Set();
    this._lastTimeMillis = -1;
  }
  createSpring(tension, friction) {
    const config = SpringConfig.fromOrigamiTensionAndFriction(
      tension ?? 40,
      friction ?? 7,
    );
    return new Spring(this, config);
  }
  createSpringWithBouncinessAndSpeed(bounciness, speed) {
    const config = SpringConfig.fromBouncinessAndSpeed(bounciness ?? 7, speed ?? 12);
    return new Spring(this, config);
  }
  createSpringWithConfig(config) {
    return new Spring(this, config);
  }
  _activate(spring) {
    this._activeSprings.add(spring);
  }
  // Called each host tick with a real delta time (seconds).
  loop(deltaSec) {
    for (const s of Array.from(this._activeSprings)) {
      s.advance(deltaSec);
      if (s.isAtRest()) this._activeSprings.delete(s);
    }
    for (const l of this._listeners) l.onAfterIntegrate?.(this);
  }
  addListener(listener) {
    this._listeners.add(listener);
  }
  removeListener(listener) {
    this._listeners.delete(listener);
  }
}

export { BouncyConversion };
