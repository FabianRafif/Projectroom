type Listener = (event: { channel: string; payload: unknown; timestamp: string }) => void;

class RealtimeBus {
  private listeners: Set<Listener> = new Set();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(channel: string, payload: unknown): void {
    const event = {
      channel,
      payload,
      timestamp: new Date().toISOString(),
    };
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // ignore closed listener
      }
    }
  }
}

const globalForRealtime = globalThis as unknown as { __projekroomRealtime?: RealtimeBus };
export const realtimeBus =
  globalForRealtime.__projekroomRealtime ??
  (globalForRealtime.__projekroomRealtime = new RealtimeBus());
