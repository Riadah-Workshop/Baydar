/** The link printed on an animal's label: opens its record in بيدر (site or app). */
export const animalLink = (id: string) => `https://baydar.tech/a/${id}`;
/** Reads an animal id back from a scanned label (full link, or just the id). */
export function animalIdFromScan(text: string): string | null {
  const m = text.trim().match(/(?:\/a\/)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|an-[\w-]+)$/i);
  return m ? m[1] : null;
}
