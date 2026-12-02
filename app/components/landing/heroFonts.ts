import { DM_Sans, Fraunces } from 'next/font/google';

/** Marketing typography (hero + landing, pricing, and contact titles). Apply `.className` on the title/text nodes only — not a shared parent, so buttons, inputs, and body stay Inter. The authenticated app does not import this module. */
export const heroFraunces = Fraunces({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  axes: ['SOFT', 'WONK', 'opsz'],
  display: 'swap',
});

export const heroDmSans = DM_Sans({
  subsets: ['latin'],
  weight: '400',
  display: 'swap',
});
