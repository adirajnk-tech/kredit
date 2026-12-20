export const TICKET_KINDS = [
  'help',
  'grievance',
  'safety',
  'data_access',
  'data_correction',
  'data_erasure',
  'consent_withdrawal',
] as const;
export type TicketKind = (typeof TICKET_KINDS)[number];

export const TICKET_CHANNELS = ['app', 'whatsapp', 'email', 'phone', 'web'] as const;
export type TicketChannel = (typeof TICKET_CHANNELS)[number];

export const TICKET_STATUSES = ['open', 'waiting_on_user', 'resolved'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export interface Ticket {
  id: string;
  reference: string;
  userId: string | null;
  channel: TicketChannel;
  kind: TicketKind;
  subject: string;
  contact: string | null;
  status: TicketStatus;
  assignedTo: string | null;
  dueAt: Date;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  userId: string | null;
  staffId: string | null;
  body: string;
  internal: boolean;
  createdAt: Date;
}

export interface TicketRepository {
  create(
    ticket: Omit<Ticket, 'status' | 'assignedTo' | 'updatedAt' | 'resolvedAt'>,
  ): Promise<Ticket>;
  findById(id: string): Promise<Ticket | null>;
  listForUser(userId: string, limit: number): Promise<Ticket[]>;
  list(filter: { status?: TicketStatus; kind?: TicketKind; limit: number }): Promise<Ticket[]>;
  update(
    id: string,
    patch: Partial<Pick<Ticket, 'status' | 'assignedTo' | 'resolvedAt'>>,
    now: Date,
  ): Promise<Ticket>;
  addMessage(message: TicketMessage): Promise<void>;
  messages(ticketId: string, includeInternal: boolean): Promise<TicketMessage[]>;
  countOpenForUser(userId: string): Promise<number>;
}
