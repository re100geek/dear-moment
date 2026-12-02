function escapeIcsText(text) {
  return String(text)
    .replace(/\\/g, '\\\\')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '');
}

function formatDateTimeUTC(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function formatDateLocal(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

export function icsFilename(date = '2026-12-25') {
  return `dearmoment-${date}.ics`;
}

export function downloadOpenIcs({ to = '', from = '', id = '', date = '2026-12-25' } = {}) {
  const [year, month, day] = date.split('-').map(Number);
  const eventDate = new Date(year, month - 1, day, 0, 0, 0);

  const nowUTC = new Date();
  const dtStamp = formatDateTimeUTC(nowUTC);
  const dtStart = formatDateLocal(eventDate);
  const dtEnd = formatDateLocal(new Date(eventDate.getTime() + 30 * 60 * 1000));

  const uid = `dearmoment-${id || 'gift'}-${date}@dearmoment-web`;
  const summary = '디어모먼트 편지 개봉일';
  const description = `${to || '소중한 사람'}에게 가는 트리 · 12월 25일 0시에 편지가 열려요.`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DearMoment//KR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Seoul',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:KST',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(uid)}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=Asia/Seoul:${dtStart}`,
    `DTEND;TZID=Asia/Seoul:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    'DESCRIPTION:디어모먼트 편지가 열렸어요',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];

  const content = lines.join('\r\n') + '\r\n';
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = icsFilename(date);
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return icsFilename(date);
}
