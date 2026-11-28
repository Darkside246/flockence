export const PIO_RECORD: string;
export const PIO_URL: string;
export const PIO_SIZE: number;
export const PIO_CREDIT: string;
export function yoloBirdCount(text: string | null | undefined): number;
export type PioPicture = { file: string; image: string; label: string };
export function labelledPictures(paths: Iterable<string>): Record<string, PioPicture[]>;
export function chooseSplit(bySplit: Record<string, PioPicture[]>, wanted?: string): { name: string; pictures: PioPicture[] };
export function pioPictureInfo(file: string): { house: "commercial" | "prototype" | null; week: number | null };
