// Variables utilisables dans les champs texte des actions : {{date}}, {{time}}, {{datetime}}, {{weekday}},
// {{tag.id}}, {{tag.name}}. Une variable inconnue est laissée telle quelle.

const TZ = process.env.TZ || 'Europe/Paris';

/** Date et heure locales (fuseau TZ) d'un instant. */
export function localParts(ms = Date.now(), tz = TZ) {
  const f = new Intl.DateTimeFormat('fr-FR', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'long', hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
    seconds: p.second,
    weekday: p.weekday,
  };
}

export function context(tag, ms = Date.now()) {
  const d = localParts(ms);
  return {
    date: d.date,
    time: d.time,
    datetime: `${d.date}T${d.time}:${d.seconds}`,
    weekday: d.weekday,
    'tag.id': tag?.id ?? '',
    'tag.name': tag?.name ?? '',
  };
}

export function render(text, ctx) {
  if (typeof text !== 'string') return text;
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k) => (k in ctx ? String(ctx[k]) : m));
}

/** Applique render à toutes les chaînes d'un objet (récursif). */
export function renderDeep(value, ctx) {
  if (typeof value === 'string') return render(value, ctx);
  if (Array.isArray(value)) return value.map((v) => renderDeep(v, ctx));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renderDeep(v, ctx)]));
  }
  return value;
}
