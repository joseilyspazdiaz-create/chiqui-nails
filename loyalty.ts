export interface ClientLoyalty {
  id: string;
  name: string;
  nameNormalized: string;
  nameTokens: string[];
  phone: string;
  phoneDigits: string;
  hearts: number;
  lastVisit: string;
  markedForDeletion: boolean;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function tokenizeName(name: string): string[] {
  const normalized = normalizeText(name);
  const parts = normalized.split(' ').filter((part) => part.length > 0);
  const unique = Array.from(new Set([normalized, ...parts].filter((t) => t.length >= 1 && t.length <= 40)));
  return unique.slice(0, 8);
}

export function extractDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function maskPhone(phoneDigits: string): string {
  if (phoneDigits.length <= 4) return phoneDigits;
  return `••••${phoneDigits.slice(-4)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function getTodayLocalISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDaysSinceVisit(lastVisitISO: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lastVisitISO);
  if (!match) return 0;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const visitUtc = Date.UTC(year, month, day);

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = todayUtc - visitUtc;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

export function formatDisplayDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  return `${day} ${months[monthIndex] ?? match[2]} ${match[1]}`;
}

export function buildWhatsAppReminderUrl(phoneDigits: string, clientName: string): string {
  const cleanName = clientName.trim() || 'bella';
  const message = `Hola ${cleanName} ✨ Han pasado 29 días desde tu último set en Chiqui_Nails. Para cuidar la salud de tu lámina ungueal, evitar filtraciones y mantener el balance estructural de tus uñas, ya es el momento ideal para tu mantenimiento 💅💖 ¿Agendamos tu cita esta semana?`;
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;
}
