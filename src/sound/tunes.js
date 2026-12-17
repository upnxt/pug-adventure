// One quiet tune for each place, eight bars long. Notes are MIDI numbers (60 is
// middle C). melody: for each bar, [beat, note, how many beats it lasts].
// arp: which chord notes are picked on each half beat; null is a rest.

const chord = (root, ...steps) => steps.map((s) => root + s);
const major = (root) => chord(root, 0, 4, 7);
const minor = (root) => chord(root, 0, 3, 7);

export const TUNES = {
  // Morning. A guitar on the back step, a music box somewhere
  yard: {
    bpm: 68, beats: 4, key: 0, picks: 'guitar', sings: 'box',
    chords: [chord(48, 0, 4, 7, 14), chord(45, 0, 3, 7, 10), chord(41, 0, 4, 7, 14), chord(43, 0, 5, 7, 12), major(48), minor(40), chord(41, 0, 4, 7, 11), chord(43, 0, 5, 7, 12)],
    arp: [0, 2, 3, 4, 5, 4, 3, 2],
    melody: [
      [[0, 76, 1.5], [2, 79, 2]], [[0, 81, 1], [1.5, 79, 0.5], [2, 76, 2]], [[0, 81, 1], [1, 84, 1.5], [3, 81, 1]], [[0, 79, 2], [2, 74, 2]],
      [[0, 76, 1], [1.5, 72, 1], [3, 79, 1]], [[0, 79, 1.5], [2, 83, 2]], [[0, 81, 1], [1, 79, 1], [2, 77, 2]], [[0, 74, 2], [2, 79, 2]],
    ],
  },
  // Late morning. Easy walking
  street: {
    bpm: 80, beats: 4, key: 7, picks: 'ukulele', sings: 'felt',
    chords: [major(55), chord(48, 0, 4, 7, 14), major(55), chord(50, 0, 4, 7), minor(52), chord(48, 0, 4, 7, 14), major(55), chord(50, 0, 5, 7)],
    arp: [0, null, 2, 3, null, 1, 3, null],
    melody: [
      [[0, 74, 1], [1, 71, 1], [2, 74, 1], [3, 79, 1]], [[0, 76, 1.5], [2, 74, 2]], [[0, 71, 1], [1, 74, 2.5]], [[0, 69, 1.5], [2, 78, 2]],
      [[0, 79, 1], [1, 76, 1.5], [2.5, 71, 1.5]], [[0, 72, 1], [1, 76, 1], [2, 79, 2]], [[0, 74, 1.5], [2, 71, 2]], [[0, 69, 3.5]],
    ],
  },
  // Afternoon. A slow waltz round the pond
  park: {
    bpm: 76, beats: 3, key: 2, picks: 'felt', sings: 'flute',
    chords: [chord(50, 0, 4, 7, 11), chord(47, 0, 3, 7, 10), major(43), chord(45, 0, 4, 7), major(50), minor(42), chord(43, 0, 4, 7, 11), chord(45, 0, 5, 7)],
    arp: [0, null, 2, 3, 4, 3],
    melody: [
      [[0, 78, 2], [2, 81, 1]], [[0, 78, 1], [1, 74, 2]], [[0, 71, 1], [1, 74, 1], [2, 79, 1]], [[0, 76, 3]],
      [[0, 78, 1], [1, 79, 1], [2, 81, 1]], [[0, 81, 2], [2, 78, 1]], [[0, 74, 1], [1, 71, 1], [2, 74, 1]], [[0, 73, 1.5], [1.5, 76, 1.5]],
    ],
  },
  // The lights are coming on. A piano in a cafe
  shops: {
    bpm: 70, beats: 4, key: 5, picks: 'felt', sings: 'felt', loud: 0.72,
    chords: [chord(41, 0, 4, 7, 11), chord(50, 0, 3, 7, 10), chord(43, 0, 3, 7, 10), chord(48, 0, 4, 7, 10), chord(45, 0, 3, 7, 10), chord(50, 0, 3, 7, 10), chord(46, 0, 4, 7, 11), chord(48, 0, 5, 7, 10)],
    arp: [0, null, 2, null, 3, 5, null, 2],
    melody: [
      [[0, 69, 1], [1, 72, 1], [2, 76, 2]], [[0, 74, 1.5], [2, 72, 1], [3, 69, 1]], [[0, 70, 1], [1, 74, 1], [2, 77, 2]], [[0, 76, 2], [2, 72, 2]],
      [[0, 72, 1], [1.5, 76, 1], [3, 79, 1]], [[0, 77, 2], [2, 74, 2]], [[0, 74, 1], [1, 77, 1], [2, 81, 2]], [[0, 79, 2], [2, 77, 2]],
    ],
  },
  // The merry-go-round: a music box waltz, for as long as the ride lasts
  merry: {
    bpm: 148, beats: 3, key: 0, picks: 'felt', sings: 'box', soon: 0.15,
    chords: [major(48), minor(45), major(41), major(43), major(48), major(41), chord(43, 0, 4, 7, 10), major(48)],
    arp: [0, null, 4, null, 5, null],
    melody: [
      [[0, 79, 1], [1, 76, 1], [2, 79, 1]], [[0, 81, 2], [2, 79, 1]], [[0, 77, 1], [1, 81, 1], [2, 84, 1]], [[0, 83, 2], [2, 79, 1]],
      [[0, 84, 1], [1, 79, 1], [2, 76, 1]], [[0, 77, 1], [1, 76, 1], [2, 74, 1]], [[0, 74, 1], [1, 79, 1], [2, 77, 1]], [[0, 76, 1], [1, 72, 1.5]],
    ],
  },
  // The last of the light on the water. Rocks gently, like a boat
  ocean: {
    bpm: 72, beats: 3, key: 7, picks: 'guitar', sings: 'flute',
    chords: [major(43), minor(40), chord(48, 0, 4, 7, 11), major(50), major(43), minor(47), chord(48, 0, 4, 7, 11), major(50)],
    arp: [0, null, 2, 3, 4, 3],
    melody: [
      [[0, 74, 2], [2, 79, 1]], [[0, 83, 2], [2, 79, 1]], [[0, 76, 1.5], [1.5, 79, 1.5]], [[0, 78, 2], [2, 74, 1]],
      [[0, 74, 1], [1, 79, 1], [2, 83, 1]], [[0, 81, 2], [2, 78, 1]], [[0, 79, 1], [1, 76, 2]], [[0, 74, 3]],
    ],
  },
  // Nearly bedtime. Somebody's left a light on
  home: {
    bpm: 60, beats: 4, key: 5, picks: 'guitar', sings: 'felt',
    chords: [major(41), minor(50), chord(46, 0, 4, 7, 11), chord(48, 0, 5, 7), major(41), minor(45), chord(46, 0, 4, 7, 11), major(48)],
    arp: [0, 2, 4, null, 3, 5, 4, null],
    melody: [
      [[0, 72, 1.5], [2, 69, 2]], [[0, 74, 1], [1, 72, 1], [2, 69, 2]], [[0, 74, 1.5], [2, 77, 2]], [[0, 72, 3.5]],
      [[0, 77, 1], [1, 76, 1], [2, 72, 2]], [[0, 76, 1.5], [2, 72, 2]], [[0, 74, 1], [1, 72, 1], [2, 70, 2]], [[0, 72, 3.5]],
    ],
  },
  // You know this one. (It belongs to everybody: it's in the public domain)
  party: {
    bpm: 104, beats: 3, key: 5, picks: 'ukulele', sings: 'box', soon: 0.4, always: true,
    chords: [major(41), major(48), chord(48, 0, 4, 7, 10), major(41), major(41), chord(48, 0, 4, 7, 10), major(41), major(41)],
    arp: [0, null, 3, null, 4, null],
    melody: [
      [[0, 74, 1], [1, 72, 1], [2, 77, 1]], [[0, 76, 2], [2, 72, 0.75], [2.75, 72, 0.25]],
      [[0, 74, 1], [1, 72, 1], [2, 79, 1]], [[0, 77, 2], [2, 72, 0.75], [2.75, 72, 0.25]],
      [[0, 84, 1], [1, 81, 1], [2, 77, 1]], [[0, 76, 1], [1, 74, 1], [2, 82, 0.75], [2.75, 82, 0.25]],
      [[0, 81, 1], [1, 77, 1], [2, 79, 1]], [[0, 77, 2], [2, 72, 0.75], [2.75, 72, 0.25]],
    ],
  },
  // Under the trees, with the first stars. A music box, a long way off
  forest: {
    bpm: 58, beats: 4, key: 0, picks: 'felt', sings: 'box',
    chords: [chord(45, 0, 3, 7, 10), major(41), major(48), major(43), minor(45), minor(50), chord(41, 0, 4, 7, 11), chord(43, 0, 5, 7)],
    arp: [0, null, 2, 4, null, 3, 5, null],
    melody: [
      [[0, 76, 1.5], [2, 81, 2]], [[0, 81, 1], [1, 79, 1], [2, 77, 2]], [[0, 76, 2], [2, 72, 1], [3, 74, 1]], [[0, 74, 3.5]],
      [[0, 72, 1], [1, 76, 1], [2, 81, 2]], [[0, 81, 1.5], [2, 77, 1], [3, 74, 1]], [[0, 72, 1], [1.5, 76, 0.5], [2, 79, 2]], [[0, 79, 1.5], [2, 74, 2]],
    ],
  },
  // Sunset. Slow picking, and someone whistling on their way home
  farm: {
    bpm: 62, beats: 4, key: 9, picks: 'guitar', sings: 'flute',
    chords: [chord(45, 0, 4, 7, 14), major(40), minor(42), chord(50, 0, 4, 7, 14), major(45), major(40), chord(50, 0, 4, 7, 11), chord(40, 0, 5, 7)],
    arp: [0, 2, 4, 3, 5, 3, 4, 2],
    melody: [
      [[0, 73, 2], [2, 76, 2]], [[0, 71, 3.5]], [[0, 69, 1], [1, 73, 1], [2, 78, 2]], [[0, 78, 1], [1, 76, 1], [2, 74, 2]],
      [[0, 76, 1.5], [2, 73, 2]], [[0, 71, 1], [1, 76, 1], [2, 80, 2]], [[0, 78, 1.5], [2, 74, 1], [3, 69, 1]], [[0, 71, 3.5]],
    ],
  },
};
