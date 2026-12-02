import { nextDue, nextFeedDue, type CarePlantDto } from "@/lib/plant-care";

/** RFC 5545 text escaping. */
const escapeText = (value: string) =>
  value
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replace(/\r?\n/g, "\\n");

/** Lines longer than 75 octets are folded with a leading space on the continuation. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  const out: string[] = [];
  let current = "";
  for (const char of line) {
    if (bytes.encode(current + char).length > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = char;
    } else current += char;
  }
  out.push(current);
  return out.join("\r\n ");
}

const ymd = (date: Date) =>
  `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
const stamp = (date: Date) => `${ymd(date)}T${date.toISOString().slice(11, 19).replace(/:/g, "")}Z`;

/**
 * A calendar file with one repeating all-day event per task (watering, feeding) of each plant, starting at the next
 * due date. Opens in Apple, Google and Outlook calendars, so website users get reminders too.
 */
export function plantCareCalendar(plants: CarePlantDto[], now: Date): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fernwood//Plant care//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Fernwood plant care",
  ];
  for (const plant of plants) {
    const until = plant.remindUntil ? new Date(plant.remindUntil) : null;
    const name = plant.nickname || plant.commonName;
    const tasks = [
      {
        key: "water",
        label: "Water",
        due: nextDue(new Date(plant.lastWatered), plant.waterEveryDays),
        every: plant.waterEveryDays,
      },
      {
        key: "feed",
        label: "Feed",
        due: nextFeedDue(
          plant.lastFed ? new Date(plant.lastFed) : null,
          plant.feedEveryDays,
          new Date(plant.createdAt),
        ),
        every: plant.feedEveryDays,
      },
    ];
    for (const task of tasks) {
      if (!task.due || !task.every) continue;
      // An overdue task starts today, so the calendar never fills with past reminders.
      const start = task.due.getTime() < now.getTime() ? now : task.due;
      // The chosen reminder period is over (or ends before the first one): nothing to put in the calendar.
      if (until && ymd(start) > ymd(until)) continue;
      lines.push(
        "BEGIN:VEVENT",
        `UID:${plant.id}-${task.key}@fernwood`,
        `DTSTAMP:${stamp(now)}`,
        `DTSTART;VALUE=DATE:${ymd(start)}`,
        `RRULE:FREQ=DAILY;INTERVAL=${task.every}${until ? `;UNTIL=${ymd(until)}` : ""}`,
        fold(`SUMMARY:${escapeText(`${task.label}: ${name}`)}`),
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      );
    }
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
