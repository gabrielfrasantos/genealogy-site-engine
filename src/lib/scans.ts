/** Document scans (KV key `scans`): which images there are, who is in them and where. */

/** Image names: lower case, no folders. They are R2 keys and URL parts, so keep names of people out of them. */
export const SCAN_FILE = /^[a-z0-9][a-z0-9_-]{0,99}\.(webp|jpg|png|svg)$/;

/** Where a person is on a page: [left, top, width, height], as fractions of the image. */
export type Box = [x: number, y: number, w: number, h: number];
export interface Mark {
  /** Page index. */
  p: number;
  b: Box;
  /** Proposed by a machine, not yet checked by a person: drawn dashed, with a note. */
  draft?: boolean;
}

export interface View {
  /** Screen pixels per image pixel, and where the image's top-left corner goes. */
  z: number;
  x: number;
  y: number;
}

const PAD = 24;

/** The view that shows the whole page. */
export function fitPage(stage: { w: number; h: number }, page: { w: number; h: number }): View {
  const z = Math.min((stage.w - 2 * PAD) / page.w, (stage.h - 2 * PAD) / page.h);
  return { z, x: (stage.w - page.w * z) / 2, y: (stage.h - page.h * z) / 2 };
}

/** The view that shows a person's boxes with some of the page around them; at most 2 screen pixels per image pixel. */
export function fitBoxes(stage: { w: number; h: number }, page: { w: number; h: number }, boxes: Box[]): View {
  const whole = fitPage(stage, page);
  if (boxes.length === 0) return whole;
  const x0 = Math.min(...boxes.map((b) => b[0])) * page.w;
  const y0 = Math.min(...boxes.map((b) => b[1])) * page.h;
  const x1 = Math.max(...boxes.map((b) => b[0] + b[2])) * page.w;
  const y1 = Math.max(...boxes.map((b) => b[1] + b[3])) * page.h;
  const z = Math.max(whole.z, Math.min(2, (stage.w - 2 * PAD) / ((x1 - x0) * 1.1), (stage.h - 2 * PAD) / ((y1 - y0) * 1.5)));
  return { z, x: stage.w / 2 - ((x0 + x1) / 2) * z, y: stage.h / 2 - ((y0 + y1) / 2) * z };
}
