const assert = require("node:assert/strict");
const { SpacedReview: review } = require("../web/spaced-review.js");

assert.equal(review.resetLabel, "02:00");
for (const zone of ["Asia/Shanghai", "America/New_York", "Asia/Kathmandu"]) {
  process.env.TZ = zone;
  for (const [previous, current] of [
    ["2026-12-12", "2026-12-13"],
    ["2026-12-31", "2027-01-01"],
    ["2028-02-29", "2028-03-01"],
    ["2026-03-07", "2026-03-08"],
    ["2026-10-31", "2026-11-01"],
  ]) {
    const midnight = new Date(current + "T00:00:00");
    const reset = new Date(current + "T02:00:00");
    assert.equal(review.dateKey(midnight), current);
    for (const now of [new Date(+midnight - 1), midnight, new Date(+reset - 1)]) {
      assert.equal(review.studyDay(now), previous);
      assert.equal(+review.nextReset(now), +reset);
    }
    assert.equal(review.studyDay(reset), current);
    const tomorrow = review.plusDays(current, 1);
    assert.equal(+review.nextReset(reset), +new Date(tomorrow + "T02:00:00"));
  }
}
console.log("Study clock passed across midnight, reset, New Year, leap day and DST.");
