export const STAGES = ["New", "Contacted", "Qualified", "Proposal Sent", "Negotiation", "Won", "Lost"] as const;
export const TEMPERATURES = ["Hot", "Warm", "Cold"] as const;
export const SOURCES = ["Website", "Referral", "Event", "Cold Outreach", "Existing Customer", "LinkedIn"] as const;
export const ROLES = ["Sales Manager", "Sales Executive", "Sales Admin"] as const;

export type Stage = (typeof STAGES)[number];
export type Temperature = (typeof TEMPERATURES)[number];
export type Source = (typeof SOURCES)[number];
export type Role = (typeof ROLES)[number];

export type User = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  active: boolean;
  hasLogin: boolean; // can sign in
  authId: string | null;
};

export type Activity = {
  id: string;
  date: string; // yyyy-mm-dd
  type: "Call" | "Email" | "Meeting" | "WhatsApp" | "Note" | "Follow-up";
  text: string;
  by: string;
  at?: string; // when it was recorded
};

export type TelegramAccount = { chatId: number; memberId: string | null; name: string; username: string; seenAt: string };

export type LogEntry = {
  id: number;
  at: string;
  by: string;
  leadId: string | null;
  company: string;
  changes: { field: string; from: string; to: string }[];
};

export type Lead = {
  id: string;
  company: string;
  contact: string;
  email: string;
  phone: string;
  value: number;
  stage: Stage;
  temperature: Temperature;
  source: Source;
  probability: number;
  lastResult: string;
  ownerId: string;
  lastContact: string;
  nextFollowUp: string;
  nextAction: string;
  quoteExpiry: string;
  notes: string;
  activities: Activity[];
};

export type Data = { users: User[]; leads: Lead[]; sessionId: string | null; error?: string };
