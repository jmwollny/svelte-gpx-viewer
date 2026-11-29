export class Pan {
  constructor(
    map,
    zoom = 15,
    pitch = 50,
    speed = 0.2,
    duration = 100,
    curve = 0.2
  ) {
    this._map = map;
    this._zoom = zoom;
    this._pitch = pitch;
    this._speed = speed;
    this._duration = duration;
    this._curve = curve;
  }
  /**
   * @param {number} zoom
   */
  zoom(zoom) {
    this._zoom = zoom;
    return this;
  }
  /**
   * @param {number} pitch
   */
  pitch(pitch) {
    this._pitch = pitch;
    return this;
  }
  /**
   * @param {number} speed
   */
  speed(speed) {
    this._speed = speed;
    return this;
  }
  /**
   * @param {number} duration
   */
  duration(duration) {
    this._duration = duration;
    return this;
  }
  /**
   * @param {number} curve
   */
  curve(curve) {
    this._curve = curve;
    return this;
  }
  pan(pos) {
    if (!pos) {
      return;
    }
    this._map.panTo(pos, {
      speed: this._speed,
      curve: this._curve,
      pitch: this._pitch,
      zoom: this._zoom,
      easing(t) {
        return t;
      },
      duration: this._duration,
    });
  }
}
