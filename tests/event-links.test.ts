import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const timeZone = "Europe/Warsaw";
const links = Array.from(page.matchAll(/<a\b[^>]*\bhref="(https:\/\/[^"]+)"/g), ([, href]) =>
  new URL(href.replaceAll("&amp;", "&")),
);

function findLink(hostname: string): URL {
  const link = links.find((url) => url.hostname === hostname);
  assert.ok(link, `Missing link to ${hostname}`);
  return link;
}

function parseCalendarTime(value: string): number {
  const parts = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value);
  assert.ok(parts, `Invalid calendar time: ${value}`);
  const [, year, month, day, hour, minute, second] = parts;
  return Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
}

test("Google Calendar uses the date, time and duration shown in the invitation", () => {
  const calendar = findLink("calendar.google.com");
  assert.equal(calendar.searchParams.get("action"), "TEMPLATE");
  assert.equal(calendar.searchParams.get("stz"), timeZone);
  assert.equal(calendar.searchParams.get("etz"), timeZone);

  const dates = calendar.searchParams.get("dates")?.split("/");
  assert.ok(dates && dates.length === 2, "Calendar requires a start and end time");
  const [start, end] = dates.map(parseCalendarTime);

  const times = Array.from(page.matchAll(/<time\b[^>]*\bdatetime="([^"]+)"[^>]*>([^<]+)<\/time>/g));
  assert.equal(times.length, 2, "Expected a time in the date banner and event card");
  for (const [, timestamp] of times) {
    assert.equal(Date.parse(timestamp), start);
  }

  const duration = /<span class="duration">·\s*(\d+)\s+минут<\/span>/.exec(page);
  assert.ok(duration, "Missing duration in the event card");
  assert.equal((end - start) / 60_000, Number(duration[1]));

  const dateParts = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone,
  }).formatToParts(start);
  const parts = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]));
  const cardTime = `${parts.hour}:${parts.minute}`;
  assert.equal(times[0][2], `${parts.day} ${parts.month} ${parts.year} · ${cardTime}`);
  assert.equal(times[1][2], cardTime);
});

test("Google Maps and Google Calendar both use the venue shown in the invitation", () => {
  const places = Array.from(page.matchAll(/<span lang="pl">([^<]+)<\/span>/g), ([, name]) => name);
  assert.equal(places.length, 2, "Expected a venue and street address");
  const [venue, street] = places;
  const address = `${venue}, ${street}, Warszawa`;

  const maps = findLink("www.google.com");
  assert.equal(maps.pathname, "/maps/search/");
  assert.equal(maps.searchParams.get("api"), "1");
  assert.equal(maps.searchParams.get("query"), address);
  assert.equal(findLink("calendar.google.com").searchParams.get("location"), address);
});

test("Tickets are included in the Calendar event description without a separate button", () => {
  const details = findLink("calendar.google.com").searchParams.get("details");
  assert.ok(details, "Missing Calendar event description");
  assert.match(details, /^Билеты \(PDF\): https:\/\/drive\.google\.com\/file\/d\/[^/?]+\/view(?:\?\S+)?$/);
  assert.doesNotMatch(page, /id="tickets"|Скачать билеты/);
});
