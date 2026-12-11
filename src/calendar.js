const encoder = new TextEncoder();

function calendarTime(seconds) {
  return new Date(seconds * 1000).toISOString().replace(/[-:]|\.\d{3}/g, '');
}

function calendarText(value) {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[;,]/g, '\\$&');
}

function foldLine(line) {
  let folded = '';
  let width = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (width + bytes > 75) {
      folded += '\r\n ';
      width = 1;
    }
    folded += character;
    width += bytes;
  }
  return folded;
}

export function makeCalendarEvent(plan, city, now = Math.floor(Date.now() / 1000)) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Poymat Svet//Photo Walk//RU',
    'BEGIN:VEVENT',
    `UID:${city.id}-${plan.start}-${plan.source}@poymat-svet`,
    `DTSTAMP:${calendarTime(now)}`,
    `DTSTART:${calendarTime(plan.start)}`,
    `DTEND:${calendarTime(plan.end)}`,
    'SUMMARY:' + calendarText(plan.source === 'demo' ? 'Фотопрогулка (демо)' : 'Фотопрогулка'),
    'LOCATION:' + calendarText(city.name),
    'DESCRIPTION:' + calendarText(plan.note ?? ''),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  return lines.map(foldLine).join('\r\n');
}

export function downloadCalendarEvent(plan, city) {
  const file = new Blob([makeCalendarEvent(plan, city)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `poymat-svet-${city.id}-${plan.start}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
