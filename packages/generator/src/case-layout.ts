/**
 * Chooses one spelling for paths that differ only by case, segment by segment.
 *
 * The smallest spelling in code-unit order wins, so the result does not
 * depend on the order in which paths are observed. A pinned spelling (one that
 * already exists on disk) always wins. Spellings can change until every path
 * has been observed, so resolve output paths only after that.
 */
export class CaseLayout {
  private readonly spellings = new Map<string, string>();
  private readonly pinned = new Set<string>();

  public pin(logicalFile: string): void {
    this.observe(logicalFile, true);
  }

  public file(logicalFile: string): string {
    return this.observe(logicalFile, false);
  }

  private observe(logicalFile: string, pin: boolean): string {
    const physical: string[] = [];
    let key = "";
    for (const segment of logicalFile.split("/")) {
      key = key ? `${key}/${segment.toLowerCase()}` : segment.toLowerCase();
      const known = this.spellings.get(key);
      if (
        known === undefined ||
        (!this.pinned.has(key) && (pin || segment < known))
      )
        this.spellings.set(key, segment);
      if (pin) this.pinned.add(key);
      physical.push(this.spellings.get(key)!);
    }
    return physical.join("/");
  }
}
