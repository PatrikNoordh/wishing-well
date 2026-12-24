// Component measures from the design system's components that are not spacing tokens.
export const sizes = {
  controlSmall: 40, // small buttons and chips; their touch target is still space12
  avatar: 40,
  thumbnail: 72, // a wish's photo in a row
  checkbox: 26,
  radioDot: 12,
  optionRow: 60, // a choice in a sheet
  emptyDisc: 96,
  emptyTextWidth: 280,
  grabberWidth: 40,
  grabberHeight: 4,
  skeletonLine: 14,
  sheetListMinHeight: 104, // a list in a sheet keeps two rows, whatever lies under it
  cameraRing: 5,
  cameraLift: 28, // how far the camera button rises above the tab bar
  cameraColumn: 74, // the button with its ring
} as const;

export const borderWidths = {
  hairline: 1,
  control: 1.5, // borders that carry meaning
  focus: 2,
} as const;

// The input that lies over the code boxes. Not 0: Android hides a fully transparent view from
// TalkBack.
export const unseenInputOpacity = 0.01;

// A pressed control shrinks a little.
export const pressedScale = 0.97;

// The glass label (GlassLabel in the design system).
export const glass = { labelHeight: 28, blurIntensity: 24 } as const;

// Flex weights. Children of a box that is too small give way in proportion to their weight.
export const flex = {
  shrinksFirst: 1000, // gives way down to its minimum height before a sibling with weight 1 does
} as const;
