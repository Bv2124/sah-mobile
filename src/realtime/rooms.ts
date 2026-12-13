// Which services this app has open, so they can be joined again after the connection drops (the server forgets rooms with
// the connection). Two screens can have the same service open at once (the service and its chat), so opening is counted.

export class RoomRegistry {
  private readonly open = new Map<string, number>();

  /** A screen opened the service. Returns true when this is the first screen to do so (the room must be joined now). */
  acquire(serviceId: string): boolean {
    const count = this.open.get(serviceId) ?? 0;
    this.open.set(serviceId, count + 1);
    return count === 0;
  }

  /** A screen closed the service. Returns true when no screen has it open any more (the room can be left). */
  release(serviceId: string): boolean {
    const count = this.open.get(serviceId);
    if (count === undefined) return false;
    if (count <= 1) {
      this.open.delete(serviceId);
      return true;
    }
    this.open.set(serviceId, count - 1);
    return false;
  }

  /** Every service that should be joined after (re)connecting. */
  ids(): string[] {
    return [...this.open.keys()];
  }

  clear(): void {
    this.open.clear();
  }
}
