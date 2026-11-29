interface Point {
  x: number;
  y: number;
}

/**
 * Distance meter. Pure: it never reads a clock. Adds the Euclidean length
 * of each move, in world units. Moves with a non-finite coordinate are
 * ignored.
 */
export class Odometer {
  private total = 0;

  get distance(): number {
    return this.total;
  }

  add(from: Point, to: Point): void {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (Number.isFinite(length)) {
      this.total += length;
    }
  }

  reset(): void {
    this.total = 0;
  }
}
