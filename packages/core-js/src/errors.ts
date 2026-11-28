/**
 * Typed errors. Every failure mode gets its own class so a caller can branch on
 * the kind rather than string-matching a message.
 */

export class GubernautError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "GubernautError";
  }
}

/** The embedded controller could not be decoded, instantiated, or verified. */
export class GubernautWasmError extends GubernautError {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "GubernautWasmError";
  }
}

/**
 * Telemetry was outside the finite unit range the controller accepts.
 *
 * This is the token-free boundary doing its job, not a bug. The design is that
 * the controller takes three bounded numbers and nothing else, and refuses
 * anything else rather than coercing it, because coercion is how a text
 * channel gets in. In 1.0.x the refusal covers `NaN`, `Infinity`, `undefined`,
 * `{}`, text that JavaScript cannot read as a number, and numbers outside the
 * range, but not every value that is not a number: see "Known faults in
 * 1.0.x" in the package README.
 */
export class GubernautBoundaryError extends GubernautError {
  readonly telemetry: { intensity: number; valence: number; repetition: number };
  constructor(t: { intensity: number; valence: number; repetition: number }) {
    super(
      "telemetry rejected at the numeric boundary: " +
      `intensity=${t.intensity}, valence=${t.valence}, repetition=${t.repetition}. ` +
      "intensity and repetition must be finite in [0, 1]; valence finite in [-1, 1].",
    );
    this.name = "GubernautBoundaryError";
    this.telemetry = t;
  }
}
