/** Patrimônio sugerido: código interno do modelo + sequência (ex.: 5.001-03). */
export function nextAssetTags(prefix: string, existing: string[], count: number): string[] {
  const used = new Set(existing.map(t => t.trim().toUpperCase()));
  const tags: string[] = [];
  for (let n = 1; tags.length < count && n < 10000; n++) {
    const tag = `${prefix}-${String(n).padStart(2, '0')}`;
    if (!used.has(tag.toUpperCase())) tags.push(tag);
  }
  return tags;
}
