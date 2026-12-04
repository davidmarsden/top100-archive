import { indexClubSpells, spellLines, spellsFor, tookOverDuring } from "./clubSpells";
import { getManagerCareerSummary } from "../analytics/managerAnalytics";

const saint = [
  { season: 28, club: "AS Saint-Etienne", manager: "Carlos Miranda", endedOn: "2026-07-12", games: 4, points: 6, complete: true },
  { season: 28, club: "AS Saint-Etienne", manager: "Gianluca Ghio", startedOn: "2026-07-14", endedOn: "2026-07-24", games: 3, points: 1, complete: true },
  { season: 28, club: "AS Saint-Etienne", manager: "Raul A.", startedOn: "2026-08-21", games: 22, points: 41, complete: true },
];

test("lists a club-season's managers, with a line for a spell with no manager", () => {
  const index = indexClubSpells(saint);
  expect(spellsFor(index, "28", "AS SAINT-ETIENNE")).toHaveLength(3);
  expect(spellsFor(index, 27, "AS Saint-Etienne")).toBeNull();
  expect(spellLines(saint, 38)).toEqual([
    "Carlos Miranda: to 12 Jul · 4 games, 6 pts",
    "Gianluca Ghio: 14 Jul – 24 Jul · 3 games, 1 pt",
    "No manager: 24 Jul – 21 Aug · 9 games",
    "Raul A.: from 21 Aug · 22 games, 41 pts",
  ]);
  // Past seasons: dates only.
  expect(spellLines([{ manager: "A", endedOn: "2023-08-20" }, { manager: "B", startedOn: "2023-08-20" }])).toEqual(["A: to 20 Aug", "B: from 20 Aug"]);
});

const index = indexClubSpells([
  { club: "Borussia Mönchengladbach", season: 2, manager: "Benny Hill", startedOn: "2025-12-12", endedOn: "2025-12-18" },
  { club: "Borussia Mönchengladbach", season: 3, manager: "Tom Lee", startedOn: "2026-08-14" },
]);
const s3 = { season: "3", division: "5", position: "19", team: "Borussia Mönchengladbach", manager: "Tom Lee" };

test("a manager who took over during the season is marked", () => {
  expect(tookOverDuring(index, s3)).toBe(true);
  expect(tookOverDuring(index, { ...s3, manager: "Someone Else" })).toBe(false);
  expect(tookOverDuring(index, { ...s3, season: "4" })).toBe(false);
  expect(tookOverDuring(new Map(), s3)).toBe(false);
  // The archive's names: the last of several managers, short forms and second-account markers.
  const ghio = indexClubSpells([{ club: "AS Saint-Etienne", season: 28, manager: "Gianluca Ghio (2nd)", startedOn: "2026-07-14" }]);
  const row = { season: "28", team: "AS Saint-Etienne" };
  expect(tookOverDuring(ghio, { ...row, manager: "Libras-Boas / Ghio (2nd)" })).toBe(true);
  expect(tookOverDuring(ghio, { ...row, manager: "Ghio (2nd)" })).toBe(true);
  expect(tookOverDuring(ghio, { ...row, manager: "Ghio" })).toBe(false);
  expect(tookOverDuring(ghio, { ...row, manager: "Ghio (2nd) / Libras-Boas" })).toBe(false);
});

test("that season's bottom-three finish is not a sacking on their record (rulebook 3.1)", () => {
  expect(getManagerCareerSummary("Tom Lee", [s3], []).autoSackings).toBe(1);
  expect(getManagerCareerSummary("Tom Lee", [{ ...s3, tookOver: true }], []).autoSackings).toBe(0);
});
