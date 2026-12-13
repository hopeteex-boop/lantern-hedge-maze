// The Lantern Hedge — shared constants: stage size, levels, tuning, palette.
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Maze stage (left) and side panel (right) in logical pixels.
export const STAGE = { x: 24, y: 84, w: 916, h: 612 };
export const PANEL = { x: 964, y: 84, w: 292, h: 612 };
export const TOPBAR_H = 64;

// Each garden keeps the same night mood but shifts hue as you go deeper:
// teal-green at dusk, deeper emerald with violet accents, then indigo
// moonlit blue hedges in the old garden.
export const LEVELS = [
  {
    name: 'Dusk Rows',
    subtitle: 'The outer hedges, still warm from the day.',
    cols: 15, rows: 11, moths: 1, jars: 5,
    oilDrain: 0.5, parTime: 80,
    palette: {
      hedgeDark: '#0d2f24', hedge: '#1c6847', hedgeLight: '#2f9664',
      hedgeTop: '#5cc47f', hedgeRim: 'rgba(178, 242, 198, 0.5)',
      flower: '#f2b8d8', floorTint: [0.78, 1.0, 1.32],
      mapHedge: '#2c7d52', mapFloor: '#a9bde0',
    },
  },
  {
    name: 'Firefly Hollow',
    subtitle: 'Jars of light hide where the paths give up.',
    cols: 19, rows: 13, moths: 2, jars: 7,
    oilDrain: 0.62, parTime: 115,
    palette: {
      hedgeDark: '#0b2b2e', hedge: '#145c46', hedgeLight: '#23805f',
      hedgeTop: '#45b381', hedgeRim: 'rgba(196, 184, 255, 0.45)',
      flower: '#c9b8ff', floorTint: [0.86, 0.94, 1.5],
      mapHedge: '#1f6b50', mapFloor: '#a3b4dd',
    },
  },
  {
    name: 'Moon Gate Garden',
    subtitle: 'The old garden. The gate is listening.',
    cols: 23, rows: 15, moths: 3, jars: 9,
    oilDrain: 0.74, parTime: 155,
    palette: {
      hedgeDark: '#12264a', hedge: '#1e4f6e', hedgeLight: '#2e7396',
      hedgeTop: '#5cabc9', hedgeRim: 'rgba(190, 224, 255, 0.55)',
      flower: '#e8ecff', floorTint: [0.72, 0.9, 1.62],
      mapHedge: '#2a5d84', mapFloor: '#aebfe6',
    },
  },
];

export const TUNING = {
  playerRadius: 0.3,        // tiles
  playerSpeed: 3.55,        // tiles per second
  playerAccel: 14,          // tiles per second^2
  mothSpeed: 1.55,          // tiles per second
  mothOilLoss: 16,
  jarOilGain: 34,
  startOil: 82,
  exploreRadius: 3.6,       // tiles revealed around the lantern
  braidChance: 0.09,        // extra loops carved into the maze
};

export const PALETTE = {
  ink: '#0b1026',
  deepIndigo: '#141b3d',
  panel: 'rgba(16, 22, 48, 0.88)',
  panelEdge: 'rgba(148, 170, 255, 0.22)',
  parchment: '#f3e9d2',
  parchmentDim: '#c9bfa4',
  gold: '#ffca6a',
  goldBright: '#ffe3a3',
  teal: '#2e8f86',
  hedgeDark: '#123527',
  hedge: '#1d5c3d',
  hedgeLight: '#2f7d4f',
  hedgeTop: '#46a065',
  stone: '#3a4266',
  stoneLight: '#4a5480',
  mothBody: '#2a2140',
  mothWing: '#55477d',
  danger: '#ff8a7a',
};

export const FONT = {
  display: 'Georgia, "Times New Roman", serif',
  ui: '"Segoe UI", system-ui, -apple-system, sans-serif',
};
