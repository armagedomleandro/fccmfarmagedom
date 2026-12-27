import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFortalezaLocalDateTime, withinWindow } from "../src/lib/dates.ts";

test("janelas fictícias incluem início e fim exatos", () => {
  const opens = parseFortalezaLocalDateTime("2027-04-01T08:00");
  const closes = parseFortalezaLocalDateTime("2027-04-08T18:00");
  assert.equal(opens.toISOString(), "2027-04-01T11:00:00.000Z");
  assert.equal(closes.toISOString(), "2027-04-08T21:00:00.000Z");
  assert.equal(withinWindow(new Date(opens.getTime() - 1), opens, closes), false);
  assert.equal(withinWindow(opens, opens, closes), true);
  assert.equal(withinWindow(closes, opens, closes), true);
  assert.equal(withinWindow(new Date(closes.getTime() + 1), opens, closes), false);
  assert.equal(withinWindow(opens, null, closes), false);
});

test("datas fictícias inválidas e horário inexistente são rejeitados", () => {
  for (const value of ["2027-02-30T09:00", "2027-02-29T09:00", "2027-04-31T09:00",
    "2027-04-01T24:00", "2027-04-01T08:60", "2027-4-1T08:00"]) {
    assert.throws(() => parseFortalezaLocalDateTime(value), /Data e hora inválidas/);
  }
  assert.equal(parseFortalezaLocalDateTime("2028-02-29T09:00").toISOString(), "2028-02-29T12:00:00.000Z");
});
