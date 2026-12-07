/**
 * The numeric boundary the README promises, tested against the two faults listed
 * under "Known faults in 1.0.x".
 *
 * Both tests FAIL on 1.0.1 and 1.0.2, on purpose. They are written before the fix
 * planned for 1.0.3, so that the fix starts red and is done when they pass. Do not
 * weaken them to make a change pass: if one is wrong, say why and hand it back.
 *
 * Each test also checks something that must keep working, so a "fix" that refuses
 * everything cannot turn it green. Each failure message names every input that got
 * through, not only the first.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { Governor, INITIAL_STATE, GubernautBoundaryError, GubernautError } from "../src/index.ts";
import type { ControllerState, Telemetry } from "../src/index.ts";

const cast = <T>(v: unknown) => v as T;

/** Values that are not numbers, each of which JavaScript can read as one in range. */
const READ_AS_A_NUMBER: ReadonlyArray<readonly [string, unknown]> = [
  ["null", null],
  ['""', ""],
  ['"0.5"', "0.5"],
  ['" 0.5 "', " 0.5 "],
  ["true", true],
  ["false", false],
  ["[0.5]", [0.5]],
  ["[]", []],
  ["[[0.5]]", [[0.5]]],
  ["{ valueOf() { return 0.5 } }", { valueOf: () => 0.5 }],
  ["new Date(0)", new Date(0)],
];

const FIELDS = ["intensity", "valence", "repetition"] as const;

test("tick() refuses a value that is not a number, and does not advance state", async () => {
  // Positive control: three finite numbers in range still tick.
  const control = await Governor.create();
  const ok = { intensity: 0.5, valence: -0.5, repetition: 0.5 };
  assert.equal(Governor.accepts(ok), true);
  assert.doesNotThrow(() => control.tick(ok));

  const got: string[] = [];
  for (const field of FIELDS) {
    for (const [label, value] of READ_AS_A_NUMBER) {
      const t = { intensity: 0.5, valence: -0.5, repetition: 0.5 };
      t[field] = cast<number>(value);
      const gov = await Governor.create();
      const before = gov.state;
      // accepts() says no for all of these today. tick() has to agree.
      assert.equal(Governor.accepts(t), false, `${field}=${label}: accepts() changed its mind`);
      try {
        gov.tick(t);
        got.push(`${field}=${label}: tick() accepted it`);
        continue;
      } catch (e) {
        if (!(e instanceof GubernautBoundaryError)) {
          got.push(`${field}=${label}: threw ${String(e)} instead of GubernautBoundaryError`);
        }
      }
      if (JSON.stringify(gov.state) !== JSON.stringify(before)) {
        got.push(`${field}=${label}: refused, but state advanced`);
      }
    }
  }
  assert.deepEqual(got, [], `tick() let ${got.length} non-number inputs through`);
});

/** A start state that is not four finite numbers. */
const BAD_STATES: ReadonlyArray<readonly [string, unknown]> = [
  ...(["equilibrium", "arousal", "perseveration", "recovery"] as const).flatMap((k) => [
    [`${k}: NaN`, { ...INITIAL_STATE, [k]: NaN }],
    [`${k}: Infinity`, { ...INITIAL_STATE, [k]: Infinity }],
    [`${k}: -Infinity`, { ...INITIAL_STATE, [k]: -Infinity }],
    [`${k}: "x"`, { ...INITIAL_STATE, [k]: "x" }],
    [`${k}: null`, { ...INITIAL_STATE, [k]: null }],
    [`${k}: missing`, Object.fromEntries(Object.entries(INITIAL_STATE).filter(([n]) => n !== k))],
  ] as const),
  ["all four NaN", { equilibrium: NaN, arousal: NaN, perseveration: NaN, recovery: NaN }],
  ["{}", {}],
  ["null", null],
];

test("create(initial) refuses a state that is not four finite numbers", async () => {
  // Positive controls: no argument, a state a real run produced, and a state captured inside
  // a recovery window still work, and each resumed one carries on exactly as the governor it
  // was taken from.
  assert.ok(await Governor.create());
  const running = await Governor.create();
  const turns = [
    { intensity: 0.9, valence: -0.9, repetition: 0.9 },
    { intensity: 0.9, valence: -0.9, repetition: 0.95 },
    { intensity: 0.3, valence: 0.1, repetition: 0.2 },
  ];
  for (const t of turns) running.tick(t);
  const resumed = await Governor.create(running.state);
  const next = { intensity: 0.4, valence: -0.3, repetition: 0.6 };
  assert.deepEqual(resumed.tick(next), running.tick(next), "a valid state must resume the run");

  // A state captured inside a recovery window has recovery > 1. A fix that treats recovery
  // like the other three fields, or only accepts 0, would refuse it.
  const cooling = await Governor.create();
  const coolingTurns = [
    { intensity: 0.9, valence: -0.9, repetition: 0.2 },
    { intensity: 0.9, valence: -0.9, repetition: 0.2 },
    { intensity: 0.1, valence: 0.6, repetition: 0.0 },
  ];
  for (const t of coolingTurns) cooling.tick(t);
  assert.ok(cooling.state.recovery > 1, "the control state must be inside a recovery window");
  const resumedCooling = await Governor.create(cooling.state);
  const afterCooling = { intensity: 0.2, valence: 0.3, repetition: 0.1 };
  assert.deepEqual(resumedCooling.tick(afterCooling), cooling.tick(afterCooling),
    "a state captured mid-recovery must resume the run");

  const got: string[] = [];
  for (const [label, state] of BAD_STATES) {
    try {
      await Governor.create(cast<ControllerState>(state));
      got.push(`${label}: create() accepted it`);
    } catch (e) {
      if (!(e instanceof GubernautError)) {
        got.push(`${label}: threw ${String(e)}, which is not a GubernautError`);
      }
    }
  }
  assert.deepEqual(got, [], `create() let ${got.length} bad starting states through`);
});

test("tick() reads each field once, and refuses any value that cannot be printed", async () => {
  // A getter that answers a number to the first read and something else to the second. The
  // controller must get the value that was checked, never a second read.
  const flip = (first: unknown, second: unknown) => {
    let n = 0;
    return { get() { n += 1; return n === 1 ? first : second; } };
  };
  const plain = await Governor.create();
  const expected = plain.tick({ intensity: 0.5, valence: 0, repetition: 0 });

  const gov = await Governor.create();
  const t = { valence: 0, repetition: 0 } as Telemetry;
  Object.defineProperty(t, "intensity", flip(0.5, "x"));
  assert.deepEqual(gov.tick(t), expected, "the checked value must be the one ticked");

  const refused = await Governor.create();
  const before = refused.state;
  const u = { valence: 0, repetition: 0 } as Telemetry;
  Object.defineProperty(u, "intensity", flip(null, 0.5));
  assert.throws(() => refused.tick(u), GubernautBoundaryError);
  assert.deepEqual(refused.state, before, "a refused tick must not advance state");

  // Values whose conversion to text throws still get the boundary error, not a TypeError.
  const odd: unknown[] = [Symbol("s"), Object.create(null), { toString() { throw new Error("no"); } }];
  for (const v of odd) {
    assert.throws(() => plain.tick({ intensity: v as number, valence: 0, repetition: 0 }),
      GubernautBoundaryError);
  }
});
