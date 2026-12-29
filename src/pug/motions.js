// Each motion adds to a pose: a flat bag of numbers that all start at 0.
// Angles are radians. Positive pitch lifts the nose, positive yaw turns left.

const { sin, cos, PI, max, min, exp } = Math;
export const clamp01 = (x) => min(1, max(0, x));
export const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Up from a to b, hold, down from c to d. */
const hump = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));

export const LEGS = ['FL', 'FR', 'BL', 'BR'];

export function emptyPose() {
  return {
    bodyX: 0, bodyY: 0, bodyPitch: 0, bodyRoll: 0, bodyYaw: 0,
    short: 0, // body squashed end to end, so it isn't a sausage when it stands up
    spineYaw: 0, chestPitch: 0, chestYaw: 0,
    neckPitch: 0, neckYaw: 0, headPitch: 0, headYaw: 0, headRoll: 0,
    jaw: 0, tongue: 0, squint: 0, nose: 0,
    earsBack: 0, earsOut: 0, tailWag: 0, tailLift: 0, breath: 0,
    feet: { FL: [0, 0, 0], FR: [0, 0, 0], BL: [0, 0, 0], BR: [0, 0, 0] }, // forward, up, right
  };
}

/** How fast the tail goes, in radians a second. Happier is faster, but never a blur. */
export const wagSpeed = (excitement) => 4.5 + excitement * 5.5;

/**
 * Always running. Breathing, looking about, the odd head tilt. `wagged` is how far
 * through its wags the tail is: add wagSpeed() * dt to it every frame. (Multiplying
 * the time by a speed that changes makes the tail go faster the longer you play.)
 */
export function idle(p, t, w, excitement, wagged) {
  const breath = sin(t * 2.6);
  p.breath += breath * (0.6 + 0.4 * w);
  p.bodyY += breath * 0.004 * w;
  p.headPitch += sin(t * 2.6 - 0.6) * 0.018 * w;

  // Two slow waves that never quite line up, so the looking around doesn't loop
  const look = sin(t * 0.43) * sin(t * 0.29 + 1);
  p.neckYaw += look * 0.28 * w;
  p.headYaw += look * 0.30 * w;
  p.headRoll += smooth(0.72, 0.95, sin(t * 0.37 + 2)) * 0.38 * w;

  const wagging = 0.16 + excitement * 0.75;
  const wag = sin(wagged);
  p.tailWag += wag * wagging;
  p.bodyYaw += wag * excitement * 0.10 * w;
  p.spineYaw -= wag * excitement * 0.12 * w;
  p.bodyY += Math.abs(sin(t * 9)) * excitement * 0.022 * w;
  // Happy pugs pant
  const pant = smooth(0.35, 0.8, excitement);
  p.jaw += pant * (0.20 + 0.06 * sin(t * 17));
  p.tongue += pant * (0.8 + 0.2 * sin(t * 17));
}

/** How far through a step a foot is, and where that puts it. */
export function footPath(phase, stride, lift, duty) {
  const u = ((phase % 1) + 1) % 1;
  if (u < duty) return [stride * (0.5 - u / duty), 0]; // on the ground, going back at body speed
  const s = (u - duty) / (1 - duty);
  const eased = s * s * (3 - 2 * s);
  return [stride * (eased - 0.5), lift * sin(PI * s)];
}

/** Stride and cadence for a speed, chosen so a planted foot never slides. */
export function gaitFor(speed) {
  const run = smooth(0.9, 2.0, speed);
  const duty = 0.54 - 0.10 * run;
  const stride = min(0.10 + 0.13 * speed, 0.26);
  return { duty, stride, run, cadence: speed > 0.01 ? (speed * duty) / stride : 0 };
}

const TROT_PHASE = { FL: 0, BR: 0.03, FR: 0.5, BL: 0.53 };

export function trot(p, phase, speed, w) {
  const { duty, stride, run } = gaitFor(speed);
  for (const leg of LEGS) {
    const [x, y] = footPath(phase + TROT_PHASE[leg], stride, 0.07 + 0.04 * run, duty);
    p.feet[leg][0] += x * w;
    p.feet[leg][1] += y * w;
  }
  const a = phase * 2 * PI;
  p.bodyY += (0.012 + 0.014 * run) * cos(2 * a + 0.5) * w;
  // The waddle: a barrel on short legs rolls and swings its rear
  p.bodyRoll += 0.075 * sin(a) * w;
  p.bodyYaw += 0.085 * cos(a) * w;
  p.spineYaw -= 0.075 * cos(a) * w;
  p.chestYaw -= 0.06 * cos(a) * w;
  p.bodyPitch += 0.03 * run * sin(2 * a) * w;
  p.neckPitch += (-0.06 * run + 0.05 * sin(2 * a + 1)) * w;
  p.headPitch -= 0.045 * sin(2 * a + 0.6) * w;
  p.headRoll -= 0.04 * sin(a) * w;
  p.earsBack += 0.3 * run * w;
  p.tailWag += 0.22 * sin(a) * w;
  p.jaw += 0.16 * run * w;
  p.tongue += 0.7 * run * w;
}

/** On top of a trot: flat out, ears streaming, tongue everywhere. */
export function zoom(p, t, w) {
  p.bodyPitch -= 0.05 * w;
  p.neckPitch -= 0.10 * w;
  p.earsBack += 0.8 * w;
  p.earsOut += (0.25 + 0.2 * sin(t * 37)) * w;
  p.jaw += 0.3 * w;
  p.tongue += (0.6 + 0.3 * sin(t * 29)) * w;
  p.tailLift += 0.4 * w;
}

const SNIFF_SECONDS = 2.6;
const SNIFFS = [0.4, 0.63, 0.86, 1.08, 1.31, 1.54, 1.76]; // each sniff in the recording

function sniff(p, t) {
  const w = hump(0, 0.45, SNIFF_SECONDS - 0.4, SNIFF_SECONDS, t);
  const puff = max(...SNIFFS.map((at) => hump(at - 0.02, at + 0.06, at + 0.12, at + 0.2, t)));
  p.bodyY -= 0.045 * w;
  p.bodyPitch -= 0.10 * w;
  p.chestPitch -= 0.16 * w;
  p.neckPitch -= (0.92 - 0.05 * puff) * w;
  p.headPitch += (0.10 - 0.07 * puff) * w;
  p.neckYaw += 0.30 * sin(t * 2.6) * w;
  p.headYaw += 0.12 * sin(t * 2.6 + 0.5) * w;
  p.nose += puff * w;
  p.earsOut += 0.15 * w;
  p.tailWag += 0.25 * sin(t * 9) * w;
}

const SNEEZE_SECONDS = 1.45;
export const SNEEZE_AT = 0.74;

function sneeze(p, t) {
  // Two silent catches of breath, nose climbing each time
  const gone = 1 - smooth(SNEEZE_AT - 0.03, SNEEZE_AT + 0.05, t);
  const inhale = (0.42 * smooth(0.02, 0.22, t) + 0.58 * smooth(0.36, 0.60, t)) * gone;
  p.neckPitch += 0.34 * inhale;
  p.headPitch += 0.42 * inhale;
  p.bodyX -= 0.030 * inhale;
  p.bodyPitch += 0.07 * inhale;
  p.breath += 2.4 * inhale;
  p.jaw += 0.24 * inhale;
  p.earsBack += 0.5 * inhale;
  p.nose += inhale * (0.6 + 0.4 * sin(t * 46));
  p.squint += 0.75 * inhale;

  // "...CHOO": everything snaps forward, front feet leave the ground
  const blast = smooth(SNEEZE_AT - 0.03, SNEEZE_AT + 0.05, t) * (1 - smooth(SNEEZE_AT + 0.10, SNEEZE_AT + 0.36, t));
  p.neckPitch -= 0.78 * blast;
  p.headPitch -= 0.28 * blast;
  p.chestPitch -= 0.12 * blast;
  p.bodyX += 0.035 * blast;
  p.bodyY -= 0.035 * blast;
  p.jaw += 0.55 * blast;
  p.tongue += 0.5 * blast;
  p.squint += blast;
  p.earsOut += 0.95 * blast;
  p.tailLift += 0.5 * blast;
  const hop = hump(SNEEZE_AT - 0.01, SNEEZE_AT + 0.05, SNEEZE_AT + 0.07, SNEEZE_AT + 0.17, t);
  for (const leg of ['FL', 'FR']) p.feet[leg][1] += 0.055 * hop;

  // Then a shake to clear the head
  const s = t - (SNEEZE_AT + 0.22);
  if (s > 0) {
    const shake = sin(s * 38) * exp(-s * 6.5) * smooth(0, 0.05, s);
    p.headRoll += 0.50 * shake;
    p.headYaw += 0.22 * shake;
    p.earsOut += 0.5 * Math.abs(shake);
    p.squint += 0.7 * exp(-s * 7);
  }
}

const DIG_SECONDS = 2.7;

function dig(p, t) {
  const w = hump(0, 0.35, DIG_SECONDS - 0.4, DIG_SECONDS, t);
  const a = t * 2 * PI * 2.3;
  // Front feet take turns scraping back; rear end in the air
  for (const [leg, side] of [['FL', 1], ['FR', -1]]) {
    p.feet[leg][0] += (0.07 + 0.10 * side * cos(a)) * w;
    p.feet[leg][1] += (0.05 + 0.06 * side * sin(a)) * w;
  }
  p.bodyY += (-0.03 + 0.012 * sin(2 * a)) * w;
  p.bodyPitch -= 0.17 * w;
  p.chestPitch -= 0.10 * w;
  p.bodyRoll += 0.06 * cos(a) * w;
  p.neckPitch -= (0.62 + 0.06 * sin(2 * a)) * w;
  p.headPitch -= 0.06 * w;
  p.headRoll += 0.08 * sin(a) * w;
  p.earsOut += 0.2 * w;
  p.tailWag += 0.8 * sin(t * 11) * w;
}

const EAT_SECONDS = 2.4;

function eat(p, t) {
  const w = hump(0, 0.35, EAT_SECONDS - 0.35, EAT_SECONDS, t);
  const chew = 0.5 + 0.5 * sin(t * 2 * PI * 2.4);
  p.bodyY -= 0.045 * w;
  p.bodyPitch -= 0.10 * w;
  p.chestPitch -= 0.16 * w;
  p.neckPitch -= (0.86 - 0.05 * chew) * w;
  p.headPitch += 0.06 * w;
  p.jaw += 0.5 * chew * w;
  p.earsOut += 0.12 * chew * w;
  p.squint += 0.45 * w;
  p.tailWag += 0.8 * sin(t * 11) * w;
}

const SHAKE_SECONDS = 1.2;

function shake(p, t) {
  // Starts at the nose and travels to the tail
  const wave = (delay) => sin((t - delay) * 42) * hump(delay, delay + 0.18, SHAKE_SECONDS - 0.45 + delay, SHAKE_SECONDS - 0.1 + delay, t);
  p.headRoll += 0.55 * wave(0);
  p.headYaw += 0.15 * wave(0.04);
  p.bodyRoll += 0.20 * wave(0.12);
  p.tailWag += 0.9 * wave(0.2);
  p.earsOut += 0.7 * Math.abs(wave(0.02));
  p.squint += hump(0, 0.1, SHAKE_SECONDS - 0.4, SHAKE_SECONDS - 0.15, t);
  p.bodyY -= 0.02 * hump(0, 0.2, SHAKE_SECONDS - 0.4, SHAKE_SECONDS, t);
}

const BIG_SNIFF_SECONDS = 1.9;
const BIG_SNIFFS = [0.31, 0.59, 0.88, 1.17];

function bigSniff(p, t) {
  // Nose up, eyes closed, the whole world coming in
  const w = hump(0, 0.35, BIG_SNIFF_SECONDS - 0.4, BIG_SNIFF_SECONDS, t);
  const puff = max(...BIG_SNIFFS.map((at) => hump(at - 0.02, at + 0.06, at + 0.12, at + 0.24, t)));
  p.neckPitch += (0.20 + 0.03 * puff) * w;
  p.headPitch += (0.24 + 0.05 * puff) * w;
  p.neckYaw += 0.32 * sin(t * 3.4) * w;
  p.nose += 1.2 * puff * w;
  p.breath += 1.8 * smooth(0, BIG_SNIFF_SECONDS - 0.5, t) * w;
  p.squint += 0.95 * hump(0.1, 0.4, BIG_SNIFF_SECONDS - 0.5, BIG_SNIFF_SECONDS - 0.2, t);
  p.earsBack += 0.3 * w;
}

const SPIN_SECONDS = 1.3;

function spin(p, t) {
  const w = hump(0, 0.15, SPIN_SECONDS - 0.2, SPIN_SECONDS, t);
  trot(p, t * 4.2, 1.1, w);
  p.bodyY += 0.03 * Math.abs(sin(t * 2 * PI * 2.4)) * w;
  p.headYaw += 0.45 * w;
  p.spineYaw += 0.12 * w;
  p.jaw += 0.25 * w;
  p.tongue += 0.8 * w;
  p.earsOut += 0.35 * w;
}

const BARK_SECONDS = 1.1;

function bark(p, t) {
  for (const at of [0.12, 0.55]) {
    const woof = hump(at, at + 0.07, at + 0.12, at + 0.28, t);
    p.jaw += 0.75 * woof;
    p.neckPitch += 0.22 * woof;
    p.bodyY += 0.05 * woof;
    p.bodyX -= 0.02 * woof;
    p.earsOut += 0.5 * woof;
    for (const leg of ['FL', 'FR']) p.feet[leg][1] += 0.05 * woof;
  }
}

const HOP_SECONDS = 1.7;

function hop(p, t) {
  // Two hopeful jumps at something far too high
  for (const at of [0.2, 0.9]) {
    const u = clamp01((t - at) / 0.42);
    const up = 0.34 * 4 * u * (1 - u);
    p.bodyY += up - 0.06 * hump(at - 0.18, at - 0.03, at - 0.02, at + 0.05, t);
    p.bodyPitch += 0.5 * up;
    p.earsOut += 1.6 * up;
    for (const leg of LEGS) p.feet[leg][1] += up * (leg[0] === 'F' ? 1.25 : 0.85);
  }
  p.neckPitch += 0.32 * hump(0, 0.2, HOP_SECONDS - 0.3, HOP_SECONDS, t);
  p.headPitch += 0.2 * hump(0, 0.2, HOP_SECONDS - 0.3, HOP_SECONDS, t);
}

const FLINCH_SECONDS = 0.75;

function flinch(p, t) {
  const u = clamp01(t / 0.35), up = 0.24 * 4 * u * (1 - u);
  const w = hump(0, 0.08, 0.45, FLINCH_SECONDS, t);
  p.bodyY += up - 0.05 * w;
  for (const leg of LEGS) p.feet[leg][1] += up;
  p.bodyPitch += 0.1 * w;
  p.neckPitch += 0.2 * w;
  p.earsBack += 1.1 * w;
  p.tailLift -= 0.8 * w;
}

const TUMBLE_SECONDS = 1.1;

function tumble(p, t) {
  const u = clamp01(t / 0.6), up = 0.45 * 4 * u * (1 - u);
  p.bodyY += up;
  for (const leg of LEGS) {
    p.feet[leg][1] += up * 1.15;
    p.feet[leg][0] += (leg[0] === 'F' ? 0.08 : -0.08) * Math.min(1, up * 4);
  }
  p.bodyRoll += 0.35 * sin(t * 14) * (1 - u);
  p.earsOut += 1.4 * up;
  p.jaw += 1.2 * up;
  p.tongue += 2 * up;
}

const REACH_DOWN_SECONDS = 1;

/** Picking something up, or putting it down: the mouth opens at the bottom. */
function reachDown(p, t) {
  const w = hump(0, 0.4, 0.6, REACH_DOWN_SECONDS, t);
  p.bodyY -= 0.045 * w;
  p.bodyPitch -= 0.10 * w;
  p.chestPitch -= 0.16 * w;
  p.neckPitch -= 0.86 * w;
  p.headPitch += 0.06 * w;
  p.jaw += 0.6 * hump(0.15, 0.35, 0.45, 0.6, t);
  p.tailWag += 0.6 * sin(t * 10) * w;
}

const PADDLE_SECONDS = 1.9;

function paddle(p, t) {
  // Leaning out over the water, one paw going round
  const w = hump(0, 0.4, PADDLE_SECONDS - 0.4, PADDLE_SECONDS, t);
  const a = t * 2 * PI * 2.2;
  p.bodyX += 0.06 * w;
  p.bodyPitch -= 0.14 * w;
  p.chestPitch -= 0.06 * w;
  p.neckPitch += 0.06 * w;
  p.feet.FR[0] += (0.2 + 0.09 * cos(a)) * w;
  p.feet.FR[1] += (0.12 + 0.08 * sin(a)) * w;
  p.bodyRoll += 0.05 * sin(a) * w;
  p.earsBack += 0.5 * w;
  p.tailWag += 0.5 * sin(t * 9) * w;
}

const DIVE_SECONDS = 2.8;

function dive(p, t) {
  // Head first into a picnic basket, back legs kicking
  const w = hump(0, 0.45, DIVE_SECONDS - 0.7, DIVE_SECONDS - 0.1, t);
  const kick = sin(t * 2 * PI * 2.6);
  p.bodyY += 0.24 * w;
  p.bodyX += 0.14 * w;
  p.bodyPitch -= 0.62 * w;
  p.neckPitch -= 0.5 * w;
  p.headPitch -= 0.15 * w;
  p.headYaw += 0.35 * sin(t * 11) * w;
  for (const leg of ['FL', 'FR']) {
    p.feet[leg][0] += 0.16 * w;
    p.feet[leg][1] += 0.34 * w;
  }
  p.feet.BL[1] += (0.20 + 0.10 * kick) * w;
  p.feet.BR[1] += (0.20 - 0.10 * kick) * w;
  p.feet.BL[0] -= (0.08 + 0.10 * kick) * w;
  p.feet.BR[0] -= (0.08 - 0.10 * kick) * w;
  p.tailWag += 0.9 * sin(t * 12) * w;
}

const SLIDE_SECONDS = 1.5;

function slide(p, t) {
  // Sitting back, front paws out, ears streaming
  const w = hump(0, 0.15, SLIDE_SECONDS - 0.15, SLIDE_SECONDS, t);
  p.bodyY -= 0.10 * w;
  p.bodyPitch += 0.22 * w;
  p.neckPitch += 0.12 * w;
  for (const leg of LEGS) p.feet[leg][0] += (leg[0] === 'F' ? 0.12 : 0.14) * w;
  p.earsBack += 1.0 * w;
  p.earsOut += (0.6 + 0.25 * sin(t * 33)) * w;
  p.jaw += 0.7 * w;
  p.tongue += 1.1 * w;
  p.tailLift += 0.4 * w;
}

const PLANE_SECONDS = 4.6;
const WOOFS = [0.35, 0.8, 1.45, 1.85, 2.3, 2.95, 3.35, 3.8];

function barkAtPlane(p, t) {
  // Round and round, nose to the sky, telling it exactly what it is
  const w = hump(0, 0.2, PLANE_SECONDS - 0.4, PLANE_SECONDS, t);
  trot(p, t * 4.4, 1.2, w);
  const woof = max(...WOOFS.map((at) => hump(at, at + 0.06, at + 0.14, at + 0.3, t)));
  p.neckPitch += (0.42 + 0.14 * woof) * w;
  p.headPitch += 0.32 * w;
  p.headYaw += 0.3 * w;
  p.jaw += 0.8 * woof * w;
  p.bodyY += (0.07 * woof + 0.03 * Math.abs(sin(t * 15))) * w;
  for (const leg of ['FL', 'FR']) p.feet[leg][1] += 0.07 * woof * w;
  p.earsOut += 0.55 * woof * w;
  p.tailLift += 0.5 * w;
}

export const SNORE_SECONDS = 3.6; // in and out

/** How dreamy a pug asleep on its side is: now and then its paws run after something. */
export const dreamRun = (t) => smooth(0.45, 0.8, sin(t * 0.42 + 1) * sin(t * 0.17 + 2));

/**
 * Fast asleep. w: how far down, 0 to 1. flop: how far over it has rolled: 0 on its
 * belly, a half on its side, 1 on its back with its legs in the air. t counts from
 * when it lay down.
 */
export function sleep(p, t, w, flop) {
  const u = (t % SNORE_SECONDS) / SNORE_SECONDS;
  const full = smooth(0, 0.42, u) * (1 - smooth(0.5, 0.95, u)); // lungs
  // Rolling from belly to back goes by way of its side
  const belly = max(0, 1 - 2 * flop) * w, side = (1 - Math.abs(2 * flop - 1)) * w, back = max(0, 2 * flop - 1) * w;

  // Side: stretched right out, cheek on the ground, legs loose... and then off it goes, running in its sleep
  const run = dreamRun(t) * side;
  p.neckPitch += (-0.3 + 0.03 * full) * side;
  p.headPitch += 0.12 * side;
  p.earsOut += 0.7 * side;
  p.jaw += 0.06 * side;
  p.tongue += 0.4 * side;
  for (const [leg, x, y, phase] of [['FL', 0.12, 0.05, 0], ['FR', 0.07, 0.02, PI], ['BL', -0.1, 0.05, PI / 2], ['BR', -0.05, 0.02, 1.5 * PI]]) {
    p.feet[leg][0] += x * side + 0.1 * sin(t * 15 + phase) * run;
    p.feet[leg][1] += y * side + 0.045 * cos(t * 15 + phase) * run;
  }
  p.earsBack += 0.3 * sin(t * 15) * run;
  p.nose += 0.5 * run * Math.abs(sin(t * 7));
  p.tailWag += 0.6 * sin(t * 10) * run;
  p.breath += (1 + 5 * full) * w;
  p.squint += 2 * w;
  p.nose += 0.8 * full * w;

  // Belly: legs folded, chin on the ground
  p.bodyY += (-0.235 + 0.012 * full) * belly;
  p.neckPitch += (-0.88 + 0.05 * full) * belly;
  p.headPitch += 0.62 * belly;
  p.headRoll += 0.10 * belly;
  for (const [leg, x] of [['FL', 0.17], ['FR', 0.13], ['BL', 0.13], ['BR', 0.16]]) {
    p.feet[leg][0] += x * belly;
    p.feet[leg][1] -= 0.035 * belly;
  }

  // Back: everything flops open, and the paws run after something
  const dream = smooth(0.55, 0.8, sin(t * 0.55)) * back;
  p.neckPitch += (-1.42 + 0.06 * full) * back;
  p.headPitch += 0.75 * back;
  p.headRoll += 0.22 * back;
  p.jaw += (0.16 + 0.22 * full) * back;
  p.tongue += 0.9 * back;
  p.earsOut += 1.25 * back;
  for (const [leg, x, y, phase] of [['FL', 0.07, 0.15, 0], ['FR', 0.02, 0.11, 2], ['BL', -0.04, 0.05, 3], ['BR', -0.09, 0.08, 5]]) {
    p.feet[leg][0] += (x + 0.02 * sin(t * 0.9 + phase)) * back + 0.07 * sin(t * 17 + phase) * dream;
    p.feet[leg][1] += y * back + 0.04 * cos(t * 17 + phase) * dream;
  }
  p.tailWag += 0.5 * sin(t * 8) * dream;
}

const WALLOW_SECONDS = 3.2;
const wallowing = (t) => hump(0.15, 0.7, WALLOW_SECONDS - 0.8, WALLOW_SECONDS - 0.25, t); // how far over

function wallow(p, t) {
  // On its back in something wonderful, wriggling
  const w = hump(0, 0.35, WALLOW_SECONDS - 0.45, WALLOW_SECONDS, t);
  sleep(p, t, w, wallowing(t));
  p.squint -= 1.2 * w;
  p.bodyRoll += 0.34 * sin(t * 11) * w;
  p.spineYaw += 0.25 * sin(t * 11 + 1) * w;
  p.neckYaw += 0.4 * sin(t * 11 + 2) * w;
  for (const [leg, phase] of [['FL', 0], ['FR', 1.6], ['BL', 3.1], ['BR', 4.7]]) {
    p.feet[leg][0] += 0.09 * sin(t * 13 + phase) * w;
    p.feet[leg][1] += 0.05 * cos(t * 13 + phase) * w;
  }
  p.tailWag += 0.8 * sin(t * 11) * w;
}

/** Trotting about with something in its mouth, very proud. */
/** Doggy paddle: level in the water, chin up, all four legs going. speed 0 is treading water. */
/** Paddling, faster the faster it goes. */
export const paddleSpeed = (speed) => 7 + 3.5 * speed;

/** `paddled` is how far round its strokes it's got: add paddleSpeed() * dt each frame, so a change of speed never makes it jump. */
export function swim(p, t, w, paddled) {
  p.bodyPitch += 0.13 * w;
  p.bodyY += 0.03 * sin(t * 2.6) * w;
  p.bodyRoll += 0.07 * sin(paddled * 0.5) * w;
  p.spineYaw += 0.07 * sin(paddled * 0.5 + 1) * w;
  p.neckPitch += 0.14 * w;
  p.headPitch -= (0.16 + 0.03 * sin(t * 2.6 + 1)) * w;
  for (const [leg, phase] of [['FL', 0], ['BR', 0.4], ['FR', PI], ['BL', PI + 0.4]]) {
    const a = paddled + phase, front = leg[0] === 'F';
    p.feet[leg][0] += ((front ? 0.08 : -0.05) + 0.12 * Math.cos(a)) * w;
    p.feet[leg][1] += ((front ? 0.16 : 0.1) + 0.08 * sin(a)) * w;
  }
  p.earsOut += 0.12 * w;
  p.tailWag += 0.4 * sin(t * 6) * w;
  p.jaw += 0.25 * w;
  p.tongue += 0.6 * w;
}

export function carry(p, w) {
  p.jaw += 0.30 * w;
  p.tongue -= p.tongue * w;
  p.neckPitch += 0.10 * w;
}

/**
 * Up on its back legs: side on to where it's going, front paws down by its sides. look: 1 if it's heading to its left, -1 to its right.
 */
export function surfStanding(p, t, w, wind, look) {
  const sway = sin(t * 3.3), bob = 0.5 + 0.5 * sin(t * 4.6);
  // Straight up and down: back legs nearly straight, spine over the feet
  p.bodyX += 0.15 * w;
  p.bodyY += (0.095 - 0.015 * bob) * w;
  p.short += w;
  p.bodyPitch += (1.52 + 0.025 * sway) * w;
  p.bodyRoll += (-0.06 * look * wind + 0.035 * sway) * w;
  // The head itself is kept level by pug.js, looking down the road
  p.neckPitch -= 0.92 * w;
  p.headPitch -= 0.4 * w;
  p.neckYaw += 0.2 * look * w;
  for (const [leg, side] of [['BL', -1], ['BR', 1]]) {
    p.feet[leg][0] += 0.32 * w;
    p.feet[leg][2] += 0.05 * side * w;
  }
  for (const [leg, side] of [['FL', -1], ['FR', 1]]) {
    p.feet[leg][0] -= (0.17 - 0.02 * sin(t * 4.1 + side)) * w;
    p.feet[leg][1] += 0.42 * w;
    p.feet[leg][2] += (0.14 + 0.015 * sin(t * 5.2)) * side * w;
  }
  p.earsBack += 0.5 * wind * w;
  p.earsOut += (0.35 + 0.25 * sin(t * 31)) * wind * w;
  p.jaw += 0.45 * wind * w;
  p.tongue += 1.0 * wind * w;
  p.tailWag += 0.5 * sin(t * 8) * w;
}

/** Riding low on something that moves, ears in the wind. `wind` is 0 to 1. */
export function surf(p, t, w, wind) {
  p.bodyY += (-0.05 + 0.008 * sin(t * 9)) * w;
  p.bodyRoll += 0.05 * sin(t * 3.1) * w;
  p.earsBack += 1.1 * wind * w;
  p.earsOut += (0.35 + 0.2 * sin(t * 31)) * wind * w;
  p.jaw += 0.4 * wind * w;
  p.tongue += (0.9 + 0.1 * sin(t * 27)) * wind * w;
  p.neckPitch += 0.08 * wind * w;
  p.feet.FL[0] -= 0.02 * w;
  p.feet.FR[0] += 0.04 * w;
}

/** The same sound again and again: [seconds, sound] every 1/rate seconds. */
const every = (sound, rate, from, to) => {
  const cues = [];
  for (let k = 0; k / rate <= to; k++) if (k / rate >= from) cues.push([k / rate, sound]);
  return cues;
};

// --- Tricks, for whoever keeps patting --------------------------------------------

/** Rear down, chest up, looking up at whoever asked. w: how far, 0 to 1. */
function sitting(p, w) {
  p.bodyY -= 0.2 * w;
  p.bodyPitch += 0.58 * w;
  p.neckPitch -= 0.36 * w;
  p.headPitch += 0.1 * w;
  for (const leg of ['FL', 'FR']) p.feet[leg][0] -= 0.06 * w;
  for (const leg of ['BL', 'BR']) p.feet[leg][0] += 0.1 * w;
}

const SIT_SECONDS = 2.4;

function sit(p, t) {
  const w = hump(0, 0.35, SIT_SECONDS - 0.4, SIT_SECONDS, t);
  sitting(p, w);
  p.headRoll += 0.22 * hump(0.6, 0.9, 1.6, 1.9, t); // well?
  p.tailWag += 0.9 * sin(t * 11) * w;
  p.earsOut += 0.15 * w;
}

const PAW_SECONDS = 3;

function paw(p, t) {
  const w = hump(0, 0.35, PAW_SECONDS - 0.4, PAW_SECONDS, t);
  sitting(p, w);
  // One front paw up and out, for shaking: up, down, up, down
  const up = hump(0.45, 0.75, PAW_SECONDS - 0.75, PAW_SECONDS - 0.45, t);
  const shake = up * sin((t - 0.75) * 2 * PI * 1.6);
  p.feet.FR[0] += (0.19 + 0.02 * shake) * up;
  p.feet.FR[1] += (0.27 + 0.035 * shake) * up;
  p.feet.FR[2] += 0.07 * up;
  p.bodyRoll -= 0.06 * up; // leaning off it
  p.headRoll += 0.18 * up;
  p.tailWag += 0.9 * sin(t * 11) * w;
}

const WAVE_SECONDS = 3;

function wave(p, t) {
  const w = hump(0, 0.35, WAVE_SECONDS - 0.4, WAVE_SECONDS, t);
  sitting(p, w);
  // A paw right up by its ear, waving hello
  const up = hump(0.4, 0.7, WAVE_SECONDS - 0.7, WAVE_SECONDS - 0.4, t);
  // (the same paw it shakes with, so it's the one on the side facing whoever's watching)
  p.feet.FR[0] += 0.12 * up;
  p.feet.FR[1] += (0.34 + 0.03 * sin(t * 2 * PI * 4.4)) * up;
  p.feet.FR[2] += (0.1 + 0.07 * sin(t * 2 * PI * 2.2)) * up;
  p.bodyRoll -= 0.08 * up;
  p.headRoll += 0.15 * up;
  p.jaw += 0.3 * up;
  p.tongue += 0.7 * up;
  p.tailWag += 0.9 * sin(t * 11) * w;
}

const STAND_SECONDS = 3;

function stand(p, t) {
  // Right up on its back legs, front paws tucked, wobbling to keep its balance
  const w = hump(0, 0.45, STAND_SECONDS - 0.45, STAND_SECONDS, t);
  const wobble = sin(t * 2 * PI * 1.3);
  p.bodyY -= 0.09 * w;
  p.bodyPitch += (1.2 + 0.05 * wobble) * w;
  p.bodyRoll += 0.05 * sin(t * 2 * PI * 0.9) * w;
  p.neckPitch -= 0.95 * w;
  p.headPitch -= 0.1 * w;
  for (const [leg, phase] of [['FL', 0], ['FR', 1.4]]) {
    p.feet[leg][0] -= 0.17 * w;
    p.feet[leg][1] += (0.27 + 0.03 * sin(t * 2 * PI * 2.4 + phase)) * w;
  }
  for (const [leg, phase] of [['BL', 0], ['BR', PI]]) {
    p.feet[leg][0] += (0.12 + 0.02 * sin(t * 2 * PI * 1.3 + phase)) * w;
    p.feet[leg][1] += 0.025 * Math.max(0, sin(t * 2 * PI * 1.3 + phase)) * w; // little steps
  }
  p.jaw += 0.25 * w;
  p.tongue += 0.8 * w;
  p.earsOut += 0.3 * w;
  p.tailWag += 0.9 * sin(t * 11) * w;
}

const DOWN_SECONDS = 2.8;

function down(p, t) {
  // Flat on its belly, but wide awake, chin up and wagging
  const w = hump(0, 0.4, DOWN_SECONDS - 0.45, DOWN_SECONDS, t);
  sleep(p, 0, w, 0);
  p.breath -= w;
  p.squint -= 2 * w;
  p.neckPitch += 0.62 * w;
  p.headPitch -= 0.35 * w;
  p.headRoll += 0.2 * hump(0.8, 1.1, 1.8, 2.1, t);
  p.tailWag += 0.9 * sin(t * 11) * w;
}

const PLAY_DEAD_SECONDS = 3.4;
const playingDead = (t) => hump(0.2, 0.75, PLAY_DEAD_SECONDS - 0.7, PLAY_DEAD_SECONDS - 0.3, t);

function playDead(p, t) {
  // Bang! Over onto its back, legs in the air, very still... then straight back up, delighted
  const w = hump(0, 0.3, PLAY_DEAD_SECONDS - 0.5, PLAY_DEAD_SECONDS, t);
  sleep(p, 0, w, playingDead(t));
  p.breath -= w;
  const peek = hump(1.7, 1.8, 2.1, 2.2, t); // one eye open: is anyone watching?
  p.squint -= 0.6 * peek;
  p.tailWag += 0.9 * sin(t * 11) * smooth(PLAY_DEAD_SECONDS - 0.8, PLAY_DEAD_SECONDS - 0.5, t) * w;
}

/**
 * Things the pug can be asked to do. `turns` is how far it spins on the spot,
 * `back` how far it jumps away, `over` how far it has rolled onto its back, `cues` the sounds that go with it: [seconds, name].
 */
export const ACTIONS = {
  sniff: { seconds: SNIFF_SECONDS, pose: sniff, cues: [[0.4, 'sniff']] },
  sneeze: { seconds: SNEEZE_SECONDS, pose: sneeze, cues: [[SNEEZE_AT - 0.1, 'sneeze'], [1.02, 'flap'], [1.14, 'flap']] },
  dig: { seconds: DIG_SECONDS, pose: dig, cues: every('dig', 4.6, 0.3, DIG_SECONDS - 0.35) },
  eat: { seconds: EAT_SECONDS, pose: eat, cues: [...every('munch', 2.4, 0.35, EAT_SECONDS - 0.6), [EAT_SECONDS - 0.3, 'gulp']] },
  shake: { seconds: SHAKE_SECONDS, pose: shake, cues: every('flap', 9, 0.1, SHAKE_SECONDS - 0.2) },
  bigSniff: { seconds: BIG_SNIFF_SECONDS, pose: bigSniff, cues: [[0.3, 'bigSniff']] },
  spin: { seconds: SPIN_SECONDS, pose: spin, turns: 2, cues: [[0.1, 'yip'], [0.45, 'yip'], [0.95, 'yip'], ...every('step', 8.4, 0.1, SPIN_SECONDS - 0.2)] },
  barkAtPlane: { seconds: PLANE_SECONDS, pose: barkAtPlane, turns: 4, cues: [...WOOFS.map((at) => [at - 0.06, 'bark']), ...every('step', 8.8, 0.2, PLANE_SECONDS - 0.4)] },
  wallow: { seconds: WALLOW_SECONDS, pose: wallow, over: wallowing, cues: [[0.5, 'snort'], [1.5, 'snort'], [2.4, 'yip']] },
  bark: { seconds: BARK_SECONDS, pose: bark, cues: [[0.06, 'bark'], [0.49, 'bark']] },
  hop: { seconds: HOP_SECONDS, pose: hop, cues: [[0.2, 'boing'], [0.62, 'step'], [0.9, 'boing'], [1.32, 'step']] },
  flinch: { seconds: FLINCH_SECONDS, pose: flinch, back: 0.55, cues: [[0.02, 'yelp'], [0.35, 'step']] },
  tumble: { seconds: TUMBLE_SECONDS, pose: tumble, turns: 1, cues: [[0.03, 'boing'], [0.6, 'thud']] },
  paddle: { seconds: PADDLE_SECONDS, pose: paddle, cues: [[0.45, 'plop'], [0.9, 'splash'], [1.3, 'splash']] },
  dive: { seconds: DIVE_SECONDS, pose: dive, cues: [[0.05, 'boing'], [0.5, 'rustle'], [1.2, 'rustle'], [2.65, 'thud']] },
  slide: { seconds: SLIDE_SECONDS, pose: slide, cues: [[SLIDE_SECONDS - 0.05, 'thud']] },
  reachDown: { seconds: REACH_DOWN_SECONDS, pose: reachDown, cues: [[0.48, 'nom']] },
  // Tricks
  sit: { seconds: SIT_SECONDS, pose: sit, cues: [[0.3, 'step'], [1.0, 'yip']] },
  paw: { seconds: PAW_SECONDS, pose: paw, cues: [[0.3, 'step'], [0.8, 'yip']] },
  wave: { seconds: WAVE_SECONDS, pose: wave, cues: [[0.3, 'step'], [0.8, 'yip'], [1.6, 'yip']] },
  stand: { seconds: STAND_SECONDS, pose: stand, cues: [[0.1, 'boing'], ...every('step', 2.6, 0.6, STAND_SECONDS - 0.6), [STAND_SECONDS - 0.15, 'thud']] },
  down: { seconds: DOWN_SECONDS, pose: down, cues: [[0.4, 'thud'], [1.2, 'snort']] },
  playDead: { seconds: PLAY_DEAD_SECONDS, pose: playDead, over: playingDead, cues: [[0.55, 'thud'], [PLAY_DEAD_SECONDS - 0.5, 'boing'], [PLAY_DEAD_SECONDS - 0.2, 'yip']] },
};
