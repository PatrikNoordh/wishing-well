// A photo taken while Android had closed the app's screen, on its way to Add. Kept here and not
// in a route param, so no link can hand Add a file of its choosing.
import type { Photo } from './preparePhoto';

let recovered: Photo | null = null;

export const keepRecoveredPhoto = (photo: Photo | null) => {
  recovered = photo;
};

export const peekRecoveredPhoto = () => recovered;
