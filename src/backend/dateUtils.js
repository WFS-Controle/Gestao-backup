const TZ = 'America/Sao_Paulo';

// Criar o formatador é caro; ele é reutilizado em todas as linhas das planilhas.
const FORMATADOR = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false
});

export function getSaoPauloParts(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  const map = {};
  for (const part of FORMATADOR.formatToParts(d)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  if (map.hour === '24') map.hour = '00';
  return map;
}

export function formatDateBr(dateInput) {
  const p = getSaoPauloParts(dateInput);
  if (!p) return String(dateInput || '');
  return `${p.day}/${p.month}/${p.year}`;
}

export function formatDateTimeBr(dateInput) {
  const p = getSaoPauloParts(dateInput);
  if (!p) return String(dateInput || '');
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

export function formatDateIso(dateInput) {
  const p = getSaoPauloParts(dateInput);
  if (!p) return '';
  return `${p.year}-${p.month}-${p.day}`;
}

export function makeOrderId(dateInput = new Date()) {
  const p = getSaoPauloParts(dateInput);
  return `PED-${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}`;
}

export function ajustarParaDiaUtil(ano, mesZeroBased, dia) {
  // Compute in UTC midday to avoid DST shifts, then format ISO date
  const d = new Date(Date.UTC(ano, mesZeroBased, dia, 12, 0, 0));
  const dow = d.getUTCDay();
  if (dow === 6) d.setUTCDate(d.getUTCDate() + 2);
  if (dow === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

export function getSaoPauloTodayParts() {
  const p = getSaoPauloParts(new Date());
  return {
    year: Number(p.year),
    monthZero: Number(p.month) - 1,
    day: Number(p.day),
    isoToday: `${p.year}-${p.month}-${p.day}`
  };
}

export function parseBrOrIsoDate(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const s = String(val).trim();
  // Match dd/MM/yyyy or dd/MM/yyyy HH:mm(:ss)
  const brMatch = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (brMatch) {
    const [, dd, mm, yyyy, hh = '12', min = '00', ss = '00'] = brMatch;
    return new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}-03:00`);
  }
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? null : parsed;
}
