export type ScaffoldOffer = "github-unread" | "no-commits" | "no-harness";

export class ScaffoldOffers {
  private readonly offered = new Map<string, ScaffoldOffer>();

  offer(canonicalPath: string, offer: ScaffoldOffer): void {
    this.offered.set(canonicalPath, offer);
  }

  standing(canonicalPath: string): ScaffoldOffer | null {
    return this.offered.get(canonicalPath) ?? null;
  }
}
