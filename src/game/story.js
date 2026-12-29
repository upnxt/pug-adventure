// What there is to smell, and how finding things moves the story along.
// Nothing here is shown as words: `pic` is the picture, `name` is for screen readers.
// strength: 0 to 1. Around 0.9 and up, the pug will sneeze.
export const SMELLS = {
  boots: { place: 'yard', pic: 'boots', name: 'Your person’s boots', color: '#f0b64a', strength: 0.4 },
  tree: { place: 'yard', pic: 'squirrel', name: 'A squirrel', color: '#c9774a', strength: 0.3 },
  barbecue: { place: 'yard', pic: 'barbecue', name: 'The barbecue', color: '#d9594f', strength: 0.5 },
  flowers: { place: 'yard', pic: 'bed', name: 'Lavender', color: '#b08fe0', strength: 1 },
  sprinkler: { place: 'yard', pic: 'sprinkler', name: 'Wet grass', color: '#62a9cc', strength: 0.2 },
  sausage: { place: 'yard', pic: 'sausage', name: 'The lost sausage', color: '#ff7a2f' },
  duck: { place: 'yard', pic: 'duck', name: 'A squeaky duck', color: '#ffc21a' },
  amazing: { place: 'yard', pic: 'swirl', name: 'An amazing smell', color: '#ff5fa2' },

  mailbox: { place: 'street', pic: 'mailbox', name: 'The mailbox', color: '#5c8cbd', strength: 0.3 },
  hydrant: { place: 'street', pic: 'hydrant', name: 'The fire hydrant', color: '#de4f45', strength: 0.4 },
  car: { place: 'street', pic: 'car', name: 'A warm car', color: '#f59e6b', strength: 0.3 },
  doormat: { place: 'street', pic: 'home', name: 'The neighbors’ house', color: '#9ec4db', strength: 0.3 },
  drain: { place: 'street', pic: 'drain', name: 'The storm drain', color: '#77808c', strength: 1 },
  skateboard: { place: 'street', pic: 'skateboard', name: 'A skateboard', color: '#ff6f7d' },
  fish: { place: 'street', pic: 'fish', name: 'A fish', color: '#3fa7e0' },
  cat: { place: 'street', pic: 'cat', name: 'A grumpy cat', color: '#8a6fd1' },

  bigdog: { place: 'park', pic: 'bigdog', name: 'A very big dog', color: '#d08a55' },
  ball: { place: 'park', pic: 'ball', name: 'A lost ball', color: '#b9d63a' },
  ducks: { place: 'park', pic: 'mallard', name: 'A family of ducks', color: '#4b9c7d' },
  bread: { place: 'park', pic: 'bread', name: 'Fresh bread', color: '#eba24d' },
  slide: { place: 'park', pic: 'slide', name: 'The slide', color: '#e8685f' },
  merry: { place: 'park', pic: 'merry', name: 'The merry-go-round', color: '#f2b23c' },
  cheese: { place: 'park', pic: 'cheese', name: 'Very old cheese', color: '#f5c94b', strength: 1 },
  mole: { place: 'park', pic: 'mole', name: 'A mole', color: '#7c7694' },
  icecream: { place: 'park', pic: 'icecream', name: 'A dropped ice cream', color: '#f79db5' },

  sheep: { place: 'shops', pic: 'sheep', name: 'A sheep in a truck', color: '#b9a6c9' },
  wool: { place: 'shops', pic: 'wool', name: 'A basket of wool', color: '#f2b8c6' },
  honey: { place: 'shops', pic: 'honey', name: 'Honey', color: '#f9ac2c' },
  bubbles: { place: 'shops', pic: 'bubbler', name: 'Soap bubbles', color: '#8fd0e6' },
  croissant: { place: 'shops', pic: 'croissant', name: 'A croissant', color: '#e8a04f' },
  spice: { place: 'shops', pic: 'spice', name: 'Pepper', color: '#d8613c', strength: 1 },
  pigeon: { place: 'shops', pic: 'pigeon', name: 'Pigeons', color: '#8e9ab0' },
  deli: { place: 'shops', pic: 'sausage', name: 'A sausage from the deli, all yours', color: '#c96a4f' },
  flour: { place: 'shops', pic: 'flour', name: 'Flour from the bakery, and your person was here', color: '#e6cf9c', strength: 0.4 },

  lamb: { place: 'farm', pic: 'lamb', name: 'A lost lamb', color: '#f5c6cf' },
  hay: { place: 'farm', pic: 'haystack', name: 'Hay', color: '#f4cf6b' },
  mud: { place: 'farm', pic: 'mud', name: 'Mud', color: '#9a6f52' },
  hen: { place: 'farm', pic: 'hen', name: 'Hens', color: '#e98a72' },
  tractor: { place: 'farm', pic: 'tractor', name: 'A tractor', color: '#e4604f' },
  carrot: { place: 'farm', pic: 'carrot', name: 'A carrot', color: '#f79a4a' },
  egg: { place: 'farm', pic: 'nest', name: 'Eggs, and your person was here', color: '#f3dcb8' },
  milk: { place: 'farm', pic: 'milk', name: 'Milk, and your person was here', color: '#b9d3e6' },

  turtle: { place: 'ocean', pic: 'turtle', name: 'A sea turtle', color: '#5fa98a' },
  rod: { place: 'ocean', pic: 'rod', name: 'Fishing off the dock', color: '#4d9db4' },
  oldboot: { place: 'ocean', pic: 'oldboot', name: 'A very old boot', color: '#8a7f6c' },
  castle: { place: 'ocean', pic: 'castle', name: 'A sandcastle', color: '#e8c287' },
  crab: { place: 'ocean', pic: 'crab', name: 'A crab', color: '#ed6b52' },
  conch: { place: 'ocean', pic: 'conch', name: 'A shell with the sea in it', color: '#f8b5ad' },
  beachball: { place: 'ocean', pic: 'beachball', name: 'A beach ball', color: '#59a3d9' },
  buoy: { place: 'ocean', pic: 'buoy', name: 'A buoy with a bell', color: '#eb6152' },
  gull: { place: 'ocean', pic: 'gull', name: 'Seagulls', color: '#9fb3c4' },

  hedgehog: { place: 'forest', pic: 'hedgehog', name: 'A lost little hedgehog', color: '#d9a67c' },
  firefly: { place: 'forest', pic: 'firefly', name: 'Fireflies', color: '#ffd84a' },
  log: { place: 'forest', pic: 'log', name: 'A hollow log', color: '#b98a63' },
  toadstool: { place: 'forest', pic: 'toadstool', name: 'A bouncy toadstool', color: '#ec6a64' },
  berries: { place: 'forest', pic: 'bramble', name: 'Blackberries', color: '#b06cc0' },
  owl: { place: 'forest', pic: 'owl', name: 'A wise owl', color: '#c19a78' },
  skunk: { place: 'forest', pic: 'skunk', name: 'A skunk', color: '#a6cf58' },
  basket: { place: 'forest', pic: 'strawberries', name: 'A basket of strawberries, and your person was here', color: '#f0626f' },

  lantern: { place: 'home', pic: 'lantern', name: 'A lantern full of fireflies', color: '#ffc474' },
  curtains: { place: 'home', pic: 'curtains', name: 'The curtains, which smell of dog', color: '#e88a86' },
  sofa: { place: 'home', pic: 'sofa', name: 'The sofa', color: '#8fc3c7' },
  photo: { place: 'home', pic: 'photo', name: 'A photo of you two', color: '#f2c766' },
  nap: { place: 'home', pic: 'petbed', name: 'The best bed in the world', color: '#a99bd0' },
  toys: { place: 'home', pic: 'toybox', name: 'The toy box', color: '#f3a77a' },
  present: { place: 'home', pic: 'present', name: 'A present', color: '#7fb8e0' },
  cake: { place: 'home', pic: 'partycake', name: 'Your own birthday cake. That was the amazing smell!', color: '#fca8bd' },
};

const missing = (pic) => ({ pic, missing: true });

export class Story {
  place = 'yard';
  found = new Set();
  sniffed = false;
  followed = false;
  // The street: metCat, fishDown, carrying, friends
  // The park: metBig, metDucks, hasBread, ballAshore, hasBall, bigFriend
  // The shops: metSheep, triedWool, honeyDown, sticky, woolly
  // The ocean: metTurtle, hasCatch, turtleFed
  // Home: lit-hall, lit-lounge and lit-kitchen, surprised, blown, cakeEaten
  // The forest: metHoglet, glow-log, glow-berries and glow-toadstool, hogletFollows, hogletHome
  // The farm: lamb-hay, lamb-mud and lamb-hen when found, home-... when in, lambsHome
  did = new Set();

  /** Returns true the first time. */
  find(id) {
    if (!SMELLS[id]) throw new Error(`No smell called ${id}`);
    if (this.found.has(id)) return false;
    this.found.add(id);
    return true;
  }

  /** Where there's still a lamb to be found. */
  get #lost() {
    return ['hay', 'mud', 'hen'].filter((spot) => !this.did.has(`lamb-${spot}`));
  }

  /** Where there are still fireflies to wake. */
  get #unlit() {
    return ['log', 'berries', 'toadstool'].filter((spot) => !this.did.has(`glow-${spot}`));
  }

  /** Lanterns with nothing in them. */
  get #unfilled() {
    return ['hall', 'lounge', 'kitchen'].filter((lamp) => !this.did.has(`lit-${lamp}`)).map((lamp) => `lamp-${lamp}`);
  }

  get canEscape() {
    return this.found.has('sausage') && this.found.has('duck');
  }

  /** Things a big sniff picks up right now. */
  get trails() {
    const { did, found } = this;
    if (this.place === 'yard') {
      const ids = this.canEscape ? ['amazing'] : ['sausage', 'duck'];
      return ids.filter((id) => !found.has(id));
    }
    if (this.place === 'park') {
      if (did.has('bigFriend')) return ['wall'];
      if (did.has('hasBall')) return ['bigdog'];
      if (did.has('ballAshore')) return ['ball'];
      if (did.has('hasBread')) return ['ducks'];
      if (did.has('metDucks')) return ['bread'];
      if (found.has('ball')) return ['ducks'];
      return did.has('metBig') ? ['ball'] : ['bigdog'];
    }
    if (this.place === 'home') {
      if (did.has('cakeEaten')) return [];
      return did.has('surprised') ? ['cake'] : this.#unfilled;
    }
    if (this.place === 'forest') {
      if (did.has('hogletHome')) return ['path'];
      if (did.has('hogletFollows')) return ['den'];
      return did.has('metHoglet') && this.#unlit.length ? this.#unlit : ['hedgehog'];
    }
    if (this.place === 'ocean') {
      if (did.has('turtleFed') || did.has('hasCatch')) return ['turtle'];
      return did.has('metTurtle') ? ['rod'] : ['turtle'];
    }
    if (this.place === 'farm') {
      if (did.has('lambsHome')) return ['gate'];
      return this.#lost.length ? this.#lost : ['ewe'];
    }
    if (this.place === 'shops') {
      if (did.has('woolly') || did.has('toFarm')) return ['sheep'];
      if (did.has('sticky')) return ['wool'];
      if (did.has('honeyDown') || did.has('triedWool')) return ['honey'];
      return did.has('metSheep') ? ['wool'] : ['sheep'];
    }
    if (did.has('friends')) return ['alley'];
    if (did.has('carrying')) return ['cat'];
    if (did.has('fishDown')) return ['fish'];
    if (found.has('fish')) return ['skateboard'];
    return did.has('metCat') ? ['fish'] : ['cat', 'fish'];
  }

  /** What the pug has in mind, as a row of pictures. */
  get thought() {
    const { did, found } = this;
    if (this.place === 'yard') {
      if (this.canEscape) return ['swirl'];
      return ['sausage', 'duck'].filter((id) => !found.has(id)).map(missing);
    }
    if (this.place === 'park') {
      if (did.has('bigFriend')) return ['bigdog', 'arrow', 'swirl'];
      if (did.has('hasBall')) return ['ball', 'arrow', 'bigdog'];
      if (did.has('ballAshore')) return ['ball'];
      if (did.has('hasBread')) return ['bread', 'arrow', 'mallard'];
      if (did.has('metDucks')) return [missing('bread'), 'arrow', 'mallard'];
      if (found.has('ball')) return ['mallard', 'arrow', 'ball'];
      return did.has('metBig') ? [missing('ball')] : ['swirl'];
    }
    if (this.place === 'home') {
      if (did.has('cakeEaten')) return ['pug', 'heart', 'you'];
      if (did.has('surprised')) return ['partycake', 'heart'];
      return ['firefly', 'arrow', ...this.#unfilled.map(() => missing('lantern'))];
    }
    if (this.place === 'forest') {
      if (did.has('hogletHome')) return ['swirl'];
      if (did.has('hogletFollows')) return ['hedgehog', 'arrow', 'hogmum'];
      if (!did.has('metHoglet')) return ['swirl'];
      return [...this.#unlit.map(() => missing('firefly')), ...(this.#unlit.length ? [] : ['firefly']), 'arrow', 'hedgehog'];
    }
    if (this.place === 'ocean') {
      if (did.has('turtleFed')) return ['turtle', 'arrow', 'swirl'];
      if (did.has('hasCatch')) return ['fish', 'arrow', 'turtle'];
      return did.has('metTurtle') ? ['rod', 'arrow', 'fish'] : ['swirl'];
    }
    if (this.place === 'farm') {
      if (did.has('lambsHome')) return ['swirl'];
      return [...(this.#lost.length ? this.#lost.map(() => missing('lamb')) : ['lamb']), 'arrow', 'sheep'];
    }
    if (this.place === 'shops') {
      if (did.has('woolly') || did.has('toFarm')) return ['pug', 'arrow', 'truck'];
      if (did.has('sticky')) return ['wool', 'heart'];
      if (did.has('honeyDown')) return ['honey', 'heart'];
      if (did.has('triedWool')) return [missing('honey'), 'arrow', 'wool'];
      return did.has('metSheep') ? [missing('wool')] : ['swirl'];
    }
    if (did.has('friends')) return ['cat', 'arrow', 'swirl'];
    if (did.has('carrying')) return ['fish', 'arrow', 'cat'];
    if (did.has('fishDown')) return ['fish'];
    if (found.has('fish')) return ['skateboard', 'arrow', 'bin'];
    return did.has('metCat') ? [missing('fish')] : ['swirl'];
  }
}
