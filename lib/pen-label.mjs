/**
 * A pen's name in a sentence: "Pen A1", but never "Pen Pen 1" for a pen the farm already calls "Pen 1".
 * @param {string} name
 */
export const penLabel = (name) => (/\bpen\b/i.test(name) ? name : `Pen ${name}`);
