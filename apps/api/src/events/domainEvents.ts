import { EventEmitter } from 'node:events';
import { logger } from '../config/logger.js';

export type DomainEventName =
  | 'ticket.created'
  | 'ticket.assigned'
  | 'ticket.statusChanged'
  | 'booking.created'
  | 'booking.cancelled';

class DomainEventBus extends EventEmitter {
  emitEvent(event: DomainEventName, payload: Record<string, unknown>): void {
    logger.info({ event, ...payload }, 'Domain event emitted');
    this.emit(event, payload);
  }
}

export const domainEvents = new DomainEventBus();
