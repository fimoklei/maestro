export type ScaffoldOffer = { emptyOnGitHub: boolean };

export class ScaffoldOffers {
  private readonly offered = new Map<string, ScaffoldOffer>();

  offer(canonicalPath: string, offer: ScaffoldOffer): void {
    this.offered.set(canonicalPath, offer);
  }

  holds(canonicalPath: string): boolean {
    return this.offered.has(canonicalPath);
  }

  isEmptyOnGitHub(canonicalPath: string): boolean {
    return this.offered.get(canonicalPath)?.emptyOnGitHub ?? false;
  }
}
