// Real recordings. All are CC0: free for any use, no credit needed, but here is
// where they came from anyway. The originals are in recordings/, and
// scripts/cut-sounds.py cuts them up.
// gain: how loud. rate: how fast, which also makes it deeper or higher.
import { CLIPS } from './clips.js';

const at = (who, id) => `${who}, https://freesound.org/s/${id}/`;

const TAKES = {
  // The pug
  bark: { gain: 0.5, from: at('Pug Woof 2 by RICHERlandTV', 273688) },
  sneeze: { gain: 0.6, from: at('sneezing the dog.wav by blukotek', 424949) },
  sniff: { gain: 0.4, rate: 0.9, from: at('Dog Sniffing.wav by esperri', 118965) },
  bigSniff: { gain: 0.5, rate: 0.72, from: at('Dog Sniffing.wav by esperri', 118965) },
  munch: { gain: 0.5, from: at('15-Dog_feeding.wav by 14FPanskaBartakova_Tereza', 420205) },
  snort: { gain: 0.45, from: at('Pug Dog Grunts, Breaths, Snarls by EpicWizard', 377001) },
  snoreIn: { gain: 0.42, from: at('pug roncando.wav by Isaroru', 560058) },
  snoreOut: { gain: 0.16, from: at('Pug Dog Grunts, Breaths, Snarls by EpicWizard', 377001) },
  yip: { gain: 0.3, from: at('Pug Dog Whining and Barking.wav by joelcarrsound', 521829) },
  yelp: { gain: 0.36, from: at('Pug Dog Whining and Barking.wav by joelcarrsound', 521829) },
  // Everyone else
  whine: { gain: 0.36, rate: 0.62, from: at('Pug Dog Whining and Barking.wav by joelcarrsound', 521829) },
  bigBark: { gain: 0.6, rate: 0.85, from: at('Barking 2.wav by Mrthenoronha', 420449) },
  hiss: { gain: 0.4, from: at('Cat Growling and Hissing by dinoroki', 679954) },
  mrrow: { gain: 0.36, from: at('Cat Growling and Hissing by dinoroki', 679954) },
  meow: { gain: 0.36, from: at('female cat short meoow by Lupsi', 448018) },
  quack: { gain: 0.42, from: at('FEMALE DUCK - 1 by SamuelGremaud', 517792) },
  peep: { gain: 0.16, from: at('Waterfowl - Ducklings, Take 2 by TheKingOfGeeks360', 842314) },
  baa: { gain: 0.42, from: at('Ewe baa by satoristudios3', 677221) },
  coo: { gain: 0.2, from: at('creatures-pigeon.wav by MinigunFiend', 175217) },
  wings: { gain: 0.42, from: at('pigeons_fly away_ wing flaps_CsG by csaszi', 528250) },
  chirp: { gain: 0.24, from: at('Ground Squirrel Second Chirp by burgersmoke', 640993) },
  purr: { gain: 0.5, loop: true, from: at('Cat Purr by msalvado', 509524) },
};

export const SAMPLES = Object.fromEntries(Object.entries(TAKES).map(([name, take]) => [name, { file: `${name}.wav`, clips: CLIPS[name], rate: 1, ...take }]));
