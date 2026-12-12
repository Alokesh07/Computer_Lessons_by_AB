const calendarUrl = "https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics";
const cacheDurationMs = 6 * 60 * 60 * 1000;
let cachedCalendar = null;

function unfoldCalendarLines(calendarText) {
  return calendarText
    .replace(/\r\n[ \t]/g, "")
    .replace(/\n[ \t]/g, "")
    .split(/\r?\n/);
}

function unescapeCalendarText(value) {
  return value
    .replace(/\\n/gi, " ")
    .replaceAll(String.raw`\,`, ",")
    .replaceAll(String.raw`\;`, ";")
    .replaceAll(String.raw`\\`, "\\")
    .trim();
}

function parseCalendarEvents(calendarText) {
  const lines = unfoldCalendarLines(calendarText);
  const events = [];
  let eventLines = null;

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      eventLines = [];
      continue;
    }

    if (line === "END:VEVENT" && eventLines) {
      const startLine = eventLines.find((item) => item.startsWith("DTSTART"));
      const summaryLine = eventLines.find((item) => item.startsWith("SUMMARY"));
      const statusLine = eventLines.find((item) => item.startsWith("STATUS"));
      const separatorIndex = startLine?.indexOf(":") ?? -1;
      const dateValue = separatorIndex >= 0 ? startLine.slice(separatorIndex + 1) : "";
      const dateMatch = dateValue.match(/^(\d{4})(\d{2})(\d{2})/);

      if (dateMatch && summaryLine && statusLine !== "STATUS:CANCELLED") {
        const summarySeparator = summaryLine.indexOf(":");
        const date = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`;
        events.push({
          id: `${date}-${unescapeCalendarText(summaryLine.slice(summarySeparator + 1))}`,
          date,
          name: unescapeCalendarText(summaryLine.slice(summarySeparator + 1))
        });
      }

      eventLines = null;
      continue;
    }

    if (eventLines) eventLines.push(line);
  }

  return events;
}

function formatIndiaDate(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function addCalendarDays(dateText, days) {
  const [year, month, day] = dateText.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export async function getIndianFestivals() {
  if (cachedCalendar && Date.now() - cachedCalendar.fetchedAt < cacheDurationMs) {
    return cachedCalendar.events;
  }

  const response = await fetch(calendarUrl, {
    headers: { Accept: "text/calendar" },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    throw new Error(`Google Calendar returned HTTP ${response.status}.`);
  }

  const calendarText = await response.text();
  if (!calendarText.includes("BEGIN:VCALENDAR")) {
    throw new Error("Google Calendar returned an invalid calendar feed.");
  }

  const today = formatIndiaDate(new Date());
  const horizon = addCalendarDays(today, 400);
  const events = parseCalendarEvents(calendarText)
    .filter((event) => event.date >= today && event.date <= horizon)
    .sort((first, second) => first.date.localeCompare(second.date));

  cachedCalendar = { fetchedAt: Date.now(), events };
  return events;
}

