// Mid-season manager changes (netlify/functions/club-spells.js): for each club-season in which the
// manager changed, every spell with its dates and, for the current season, the manager's record.
import { normaliseClub } from "./clubNameUtils";

const key = (season, club) => `${Number(season)}|${normaliseClub(club)}`;

// { "28|saint etienne": [spell, ...] }, spells in order.
export const indexClubSpells = (spells = []) => {
  const index = new Map();
  spells.forEach((spell) => {
    const k = key(spell.season, spell.club);
    if (!index.has(k)) index.set(k, []);
    index.get(k).push(spell);
  });
  return index;
};

export const spellsFor = (index, season, club) => (index && club ? index.get(key(season, club)) || null : null);

const MARKER = /\s*\((\d+(?:st|nd|rd|th)?)\)\s*$/i;
const markerOf = (name) => (String(name || "").trim().match(MARKER)?.[1] || "").toLowerCase();
const nameTokens = (name) => String(name || "").replace(MARKER, "").normalize("NFD").replace(/\p{Diacritic}/gu, "")
  .toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 1);

// The archive's name for a manager is often a short form of their Soccer Manager name ("Ghio (2nd)"
// for "Gianluca Ghio (2nd)", "Beddows" for "Sir Stephen Beddows (God)"): it matches when every word
// of it is in the Soccer Manager name and any second-account marker is the same.
const sameManager = (archiveName, smName) => {
  const words = nameTokens(archiveName);
  const sm = new Set(nameTokens(smName));
  return words.length > 0 && words.every((word) => sm.has(word)) && markerOf(archiveName) === markerOf(smName);
};

// Rulebook 3.1: a manager who took over during the season is not held to that season's finish
// (no sacking or relegation on their record). True when the row's final manager (the last of
// "A / B") is the club's last manager that season and their spell started after the season began.
export const tookOverDuring = (index, row) => {
  const spells = spellsFor(index, row?.season, row?.team);
  if (!spells?.length) return false;
  const last = spells[spells.length - 1];
  const finalManager = String(row.manager || "").split("/").map((part) => part.trim()).filter(Boolean).pop();
  return Boolean(last.startedOn) && sameManager(finalManager, last.manager);
};

const day = (value) => new Date(`${value}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const daysBetween = (a, b) => (new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000;

// One line per spell ("Raul A.: from 21 Aug · 22 games, 41 pts"), with a line for any gap of more
// than two days with no manager. played: the club's games this season, to count a gap's games when
// every spell's record is known.
export const spellLines = (spells = [], played = null) => {
  const gaps = spells.filter((spell, i) => spell.endedOn && spells[i + 1]?.startedOn && daysBetween(spell.endedOn, spells[i + 1].startedOn) > 2);
  // With every spell's record known and a single gap, the gap's games are the rest of the season's.
  const recorded = spells.every((spell) => Number.isFinite(spell.games) && spell.complete !== false);
  const rest = recorded && Number.isFinite(Number(played)) ? Number(played) - spells.reduce((sum, spell) => sum + spell.games, 0) : null;
  const gapGames = gaps.length === 1 && rest > 0 ? rest : null;
  const lines = [];
  spells.forEach((spell, i) => {
    const when = spell.startedOn && spell.endedOn ? `${day(spell.startedOn)} – ${day(spell.endedOn)}`
      : spell.startedOn ? `from ${day(spell.startedOn)}`
        : spell.endedOn ? `to ${day(spell.endedOn)}` : "all season";
    const record = Number.isFinite(spell.games)
      ? ` · ${plural(spell.games, "game")}, ${plural(spell.points, "pt")}${spell.complete === false ? " (approx.)" : ""}`
      : "";
    lines.push(`${spell.manager}: ${when}${record}`);
    if (gaps.includes(spell)) {
      lines.push(`No manager: ${day(spell.endedOn)} – ${day(spells[i + 1].startedOn)}${gapGames ? ` · ${plural(gapGames, "game")}` : ""}`);
    }
  });
  return lines;
};
