export interface RelayEvent {
  type: "change" | "ping" | "alert";
  entity?: "task" | "plan" | "project" | "kb";
  action?: "create" | "update" | "delete" | "claim" | "report";
  id?: string;
  projectId?: string;
  taskId?: string;
  planId?: string;
  summary?: string;
  actorId?: string;
  ts: string;
}

type EventListener = (event: RelayEvent) => void;

const listeners = new Set<EventListener>();

export function subscribeRelayEvents(listener: EventListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function broadcastRelayEvent(event: Omit<RelayEvent, "ts"> & { ts?: string }): void {
  const fullEvent: RelayEvent = {
    ...event,
    ts: event.ts ?? new Date().toISOString(),
  };

  for (const listener of listeners) {
    try {
      listener(fullEvent);
    } catch (err) {
      console.error("[events] listener error:", err);
    }
  }
}
