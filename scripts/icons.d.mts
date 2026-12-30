export function squared(svg: string): { side: number; svg: string };
export function ico(pngs: { size: number; png: Buffer }[]): Buffer;
export function iconsFrom(svg: string): Promise<Record<string, Buffer>>;
