// src/ManagerProfiles.js
import React, { useEffect, useMemo, useState } from "react";
import { Users, Search as SearchIcon } from "lucide-react";
import { buildManagerPrediction } from "./utils/managerPredictor";
import CupHonoursPanel from "./components/CupHonoursPanel";

/* ------------------------------
   Status helpers (mirror App.js)
------------------------------ */
const isChampion = (pos) => parseInt(pos || 0, 10) === 1;

const isAutoPromoPos = (div, pos) => {
  const d = parseInt(div || 0, 10);
  const p = parseInt(pos || 0, 10);
  // positions 2–3 in D2–D5
  return d >= 2 && d <= 5 && (p === 2 || p === 3);
};

const isTitlePromo = (div, pos) => {
  // champions in D2–D5 are promoted as champions
  const d = parseInt(div || 0, 10);
  return d >= 2 && d <= 5 && isChampion(pos);
};

const isPlayoffBand = (div, pos) => {
  const d = parseInt(div || 0, 10);
  const p = parseInt(pos || 0, 10);
  return d >= 2 && d <= 5 && p >= 4 && p <= 7;
};

const isRelegated = (div, pos) => {
  const d = parseInt(div || 0, 10);
  const p = parseInt(pos || 0, 10);
  return d >= 1 && d <= 4 && p >= 17 && p <= 20;
};

const isAutoSacked = (season, pos) => {
  const s = parseInt(season || 0, 10);
  const p = parseInt(pos || 0, 10);

  if (!s || !p) return false;

  // S1–S9: bottom 2 sacked = 19th–20th
  if (s >= 1 && s <= 9) return p >= 19 && p <= 20;

  // S10 onwards: bottom 3 sacked = 18th–20th
  return p >= 18 && p <= 20;
};

// Normalizers (must match App.js)
const normDiv = (d) => {
  const m = String(d || "").match(/\d+/);
  return m ? m[0] : String(d || "").trim();
};

const normalizeName = (s) =>
  String(s || "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(fc|cf|afc|sc|club)\b/gi, " ")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const playoffWinnerKey = (season, division, team) =>
  `${String(season || "").trim()}|${normDiv(division)}|${normalizeName(team)}`;

/* ------------------------------
   Small UI bits
------------------------------ */
const StatPill = ({ label, value, color }) => (
  <span
    className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg text-xs font-semibold border ${color}`}
  >
    {label}
    <span className="inline-block px-1.5 py-0.5 bg-white/70 rounded">
      {value}
    </span>
  </span>
);

const formLabel = (score) => {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Strong";
  if (score >= 55) return "Solid";
  if (score >= 40) return "Patchy";
  return "Poor";
};

const trendLabel = (score) => {
  if (score >= 20) return "Surging";
  if (score >= 10) return "Improving";
  if (score > -10) return "Stable";
  if (score > -20) return "Sliding";
  return "Declining";
};

const SectionTitle = ({ children }) => (
  <h3 className="text-lg font-bold flex items-center gap-2 mb-3">
    <Users className="w-4 h-4 text-slate-600" />
    {children}
  </h3>
);

/* Badge next to position */
const posBadge = ({ season, division, position, isPlayoffWinner, isFinalManager, tookOver }) => {
  if (isFinalManager && !tookOver && isAutoSacked(season, position)) {
  return { bg: "bg-rose-600", text: "text-white", content: "⛔" };
}

if (isFinalManager && !tookOver && isRelegated(division, position)) {
  return { bg: "bg-red-600", text: "text-white", content: "⬇️" };
}

if (isFinalManager && isChampion(position)) {
  return { bg: "bg-yellow-500", text: "text-white", content: "👑" };
}

if (isFinalManager && (isAutoPromoPos(division, position) || isPlayoffWinner)) {
  return { bg: "bg-green-600", text: "text-white", content: "⬆️" };
}

  return { bg: "bg-gray-200", text: "text-gray-800", content: "" };
};
/* Utility: split multi-manager names like "Kennedy / Marsden" */
const splitManagers = (raw) => {
  const s = String(raw || "").trim();
  if (!s) return ["???"];

  const parts = s
    .split("/")
    .map((x) => x.trim())
    .filter(Boolean);

  // If it was a multi-name, return individuals + the combined label.
  return parts.length > 1 ? [...parts, s] : parts;
};


const getOutcomeManager = (raw) => {
  const s = String(raw || "").trim();
  if (!s) return "???";

  const parts = s
    .split("/")
    .map((x) => x.trim())
    .filter(Boolean);

  return parts.length ? parts[parts.length - 1] : "???";
};

const isOutcomeManager = (row, name) =>
  normalizeName(getOutcomeManager(row.manager)) === normalizeName(name);


/* ------------------------------
   Main component
------------------------------ */
// Appointment profile (rulebook 3.2): where the manager stands among this season's managers on the
// parts of the appointment score that come from public records, and which way they're heading.
const TRAJECTORY = {
  rising: ["↗ Rising", "bg-emerald-50 text-emerald-800 border-emerald-200"],
  steady: ["→ Steady", "bg-gray-50 text-gray-800 border-gray-200"],
  falling: ["↘ Falling", "bg-red-50 text-red-800 border-red-200"],
  new: ["New this season", "bg-indigo-50 text-indigo-800 border-indigo-200"],
};
const roughly = (percentile) => Math.max(5, Math.min(95, Math.round(percentile / 10) * 10));

const ordinalRank = (n) => {
  const v = Number(n) % 100;
  const s = ["th", "st", "nd", "rd"];
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

export const AppointmentProfile = ({ profile, managers }) => {
  if (!profile) return null;
  const [trajectory, trajectoryColour] = TRAJECTORY[profile.trajectory] || TRAJECTORY.steady;
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
      <div>
        <h4 className="text-lg font-bold">Appointment profile</h4>
        <p className="text-sm text-gray-700 mt-1">
          Roughly where this manager would stand if they applied for a club today, among this season's managers, from the
          public-record parts of the appointment score (rulebook 3.2). Activity and conduct, which the admin team assesses, aren't included.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <StatPill label="Level" value={profile.level} color="bg-purple-50 text-purple-800 border-purple-200" />
        {profile.rank && <StatPill label="Ranking" value={`${ordinalRank(profile.rank)}${managers ? ` of ${managers}` : ""}`} color="bg-teal-50 text-teal-800 border-teal-200" />}
        <StatPill label="Trajectory" value={trajectory} color={trajectoryColour} />
        {profile.strengths.length > 0 && <StatPill label="Strengths" value={profile.strengths.join(", ")} color="bg-emerald-50 text-emerald-800 border-emerald-200" />}
        {profile.weaknesses.length > 0 && <StatPill label="To work on" value={profile.weaknesses.join(", ")} color="bg-amber-50 text-amber-800 border-amber-200" />}
      </div>
      {profile.spell && (
        <p className="text-sm text-gray-700">
          Took over {profile.club}
          {profile.since ? ` on ${new Date(profile.since).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : " during the season"}:{" "}
          {profile.spell.games} games, {profile.spell.points} points.
          {profile.spell.enough
            ? ` "This season" is scored on those games: a ${ordinalRank(profile.spell.projectedPosition)}-place pace over a full season.`
            : ' Too few games yet to judge, so "this season" gets half marks.'}
        </p>
      )}
      <div className="space-y-1">
        {profile.parts.map((part) => (
          <div key={part.part} className="flex items-center gap-3 text-sm">
            <span className="w-32 text-gray-700">{part.label}</span>
            <div className="flex-1 h-2 rounded-full bg-gray-200 overflow-hidden" aria-hidden="true">
              <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${Math.max(4, part.percentile)}%` }} />
            </div>
            <span className="w-40 text-gray-600 text-xs">better than ~{roughly(part.percentile)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const ManagerProfiles = ({ allPositionData = [], winnersSet, cupHonours }) => {
  const winners = useMemo(
    () => (winnersSet instanceof Set ? winnersSet : new Set()),
    [winnersSet]
  );

  const latestSeason = useMemo(() => {
    const seasons = allPositionData
      .map((r) => parseInt(r.season || 0, 10))
      .filter((s) => Number.isFinite(s) && s > 0);

    return seasons.length ? Math.max(...seasons) : 0;
  }, [allPositionData]);

  // unique manager names: include each individual from "A / B" plus the combined label
  const managerNames = useMemo(() => {
    const names = new Set();

    for (const r of allPositionData) {
      for (const n of splitManagers(r.manager)) {
        names.add(n || "???");
      }
    }

    return [...names].sort((a, b) => a.localeCompare(b));
  }, [allPositionData]);

  const [search, setSearch] = useState("");
  const [selectedManager, setSelectedManager] = useState("");
  // Appointment profiles of this season's managers, from the appointment-scores function.
  const [profiles, setProfiles] = useState(null);
  const [managerCount, setManagerCount] = useState(0);
  useEffect(() => {
    let active = true;
    fetch("/.netlify/functions/appointment-scores?mode=profiles")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => { if (active && data?.profiles) { setProfiles(data.profiles); setManagerCount(data.managers || data.profiles.length); } })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  const profileFor = (name, rows) => {
    if (!profiles) return null;
    const byName = profiles.find((profile) => profile.manager === name);
    if (byName) return byName;
    const latestRow = rows.find((row) => parseInt(row.season || 0, 10) === latestSeason);
    return latestRow ? profiles.find((profile) => profile.club === latestRow.team) || null : null;
  };
  const [managerFilter, setManagerFilter] = useState("current");

  const filteredManagers = useMemo(() => {
    const needle = search.trim().toLowerCase();

    return managerNames.filter((n) =>
      needle ? n.toLowerCase().includes(needle) : true
    );
  }, [managerNames, search]);

  // group rows by EACH manager token
  // so “A / B” contributes to A, to B, and to “A / B”
  const rowsByManager = useMemo(() => {
    const map = new Map();

    for (const r of allPositionData) {
      const tokens = splitManagers(r.manager);

      for (const t of tokens) {
        const key = t || "???";

        if (!map.has(key)) map.set(key, []);
        map.get(key).push(r);
      }
    }

    // sort each group newest first
    for (const [, rows] of map.entries()) {
      rows.sort((a, b) => {
        const s = parseInt(b.season || 0, 10) - parseInt(a.season || 0, 10);
        if (s) return s;

        const d = parseInt(a.division || 0, 10) - parseInt(b.division || 0, 10);
        if (d) return d;

        return parseInt(a.position || 0, 10) - parseInt(b.position || 0, 10);
      });
    }

    return map;
  }, [allPositionData]);

  const managerLastSeason = useMemo(() => {
    const map = new Map();

    for (const [manager, rows] of rowsByManager.entries()) {
      const seasons = rows
        .map((r) => parseInt(r.season || 0, 10))
        .filter((s) => Number.isFinite(s) && s > 0);

      map.set(manager, seasons.length ? Math.max(...seasons) : 0);
    }

    return map;
  }, [rowsByManager]);

  const visibleManagers = useMemo(() => {
  const base = selectedManager ? [selectedManager] : filteredManagers;

  const filtered = base
    .filter((n) => rowsByManager.has(n))
    .filter((n) => {
      if (selectedManager) return true;
      if (n === "???" && managerFilter !== "all") return false;

      const lastSeason = managerLastSeason.get(n) || 0;

      if (managerFilter === "current") {
        return lastSeason === latestSeason;
      }

      if (managerFilter === "recent") {
        return lastSeason >= latestSeason - 4;
      }

      return true;
    });

    // For the current view, make browsing more useful:
    // D1 first, then league position, then manager name.
    if (!selectedManager && managerFilter === "current") {
      return [...filtered].sort((a, b) => {
        const rowA = rowsByManager
          .get(a)
          ?.find((r) => parseInt(r.season || 0, 10) === latestSeason);

        const rowB = rowsByManager
          .get(b)
          ?.find((r) => parseInt(r.season || 0, 10) === latestSeason);

        const divA = parseInt(rowA?.division || 99, 10);
        const divB = parseInt(rowB?.division || 99, 10);
        if (divA !== divB) return divA - divB;

        const posA = parseInt(rowA?.position || 99, 10);
        const posB = parseInt(rowB?.position || 99, 10);
        if (posA !== posB) return posA - posB;

        return a.localeCompare(b);
      });
    }

    return filtered;
  }, [
    selectedManager,
    filteredManagers,
    rowsByManager,
    managerFilter,
    latestSeason,
    managerLastSeason,
  ]);

const ManagerCard = ({ name }) => {
  const rows = rowsByManager.get(name) || [];
// A season still in progress has no titles, promotions or sackings yet.
const outcomeRows = rows.filter((r) => !r.inProgress && isOutcomeManager(r, name));
const managerPrediction = buildManagerPrediction(allPositionData, name);

  const titles = outcomeRows.filter((r) => isChampion(r.position)).length;

const autoPromosBase = outcomeRows.filter((r) =>
  isAutoPromoPos(r.division, r.position)
).length;

const titlePromos = outcomeRows.filter((r) =>
  isTitlePromo(r.division, r.position)
).length;

const playoffWins = outcomeRows.filter(
  (r) =>
    isPlayoffBand(r.division, r.position) &&
    winners.has(playoffWinnerKey(r.season, r.division, r.team))
).length;

const totalPromos = titlePromos + autoPromosBase + playoffWins;

const relegations = outcomeRows.filter((r) =>
  !r.tookOver && isRelegated(r.division, r.position)
).length;

const sackings = outcomeRows.filter((r) =>
  !r.tookOver && isAutoSacked(r.season, r.position)
).length;

const seasonsManaged = new Set(rows.map((r) => (r.season || "").trim())).size;
const cups = cupHonours ? cupHonours.forManager(name, rows.map((r) => ({ season: Number(r.season), club: r.team }))) : null;

    return (
      <div className="bg-white rounded-xl shadow p-4 space-y-4">
        <div className="flex items-center justify-between">
          <SectionTitle>{name || "???"}</SectionTitle>
        </div>

        {/* Stats row */}
        <div className="flex flex-wrap gap-2">
          <StatPill
            label="⬆️ Total Promotions"
            value={totalPromos}
            color="bg-emerald-50 text-emerald-800 border-emerald-200"
          />
          <StatPill
            label="🏆 Titles"
            value={titles}
            color="bg-yellow-50 text-yellow-800 border-yellow-200"
          />
          {cups && (
            <StatPill
              label="🥇 Cups"
              value={cups.length}
              color="bg-amber-50 text-amber-800 border-amber-200"
            />
          )}
          <StatPill
            label="⬆️ Auto Promotions"
            value={autoPromosBase + titlePromos}
            color="bg-green-50 text-green-800 border-green-200"
          />
          <StatPill
            label="🎟️ Playoff Wins"
            value={playoffWins}
            color="bg-emerald-50 text-emerald-800 border-emerald-200"
          />
          <StatPill
            label="⬇️ Relegations"
            value={relegations}
            color="bg-red-50 text-red-800 border-red-200"
          />
          <StatPill
            label="⛔ Sackings"
            value={sackings}
            color="bg-rose-50 text-rose-900 border-rose-200"
          />
          <StatPill
            label="📅 Seasons Managed"
            value={seasonsManaged}
            color="bg-indigo-50 text-indigo-800 border-indigo-200"
          />
        </div>

        {cups && <CupHonoursPanel honours={cups} withName="club" />}

        <AppointmentProfile profile={profileFor(name, rows)} managers={managerCount} />

        {managerPrediction && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
            <div>
              <h4 className="text-lg font-bold">Manager Prediction</h4>
              <p className="text-sm text-gray-700 mt-1">
                {managerPrediction.summarySentence}
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatPill
                label="⬆️ Title / Promotion"
                value={`${managerPrediction.prediction.titleOrPromotion}%`}
                color="bg-emerald-50 text-emerald-800 border-emerald-200"
              />
              <StatPill
                label="🎟️ Playoff / Top Four"
                value={`${managerPrediction.prediction.playoffOrTopFour}%`}
                color="bg-blue-50 text-blue-800 border-blue-200"
              />
              <StatPill
                label="😐 Mid-table"
                value={`${managerPrediction.prediction.midTable}%`}
                color="bg-gray-50 text-gray-800 border-gray-200"
              />
              <StatPill
                label="⬇️ Relegation Danger"
                value={`${managerPrediction.prediction.relegationDanger}%`}
                color="bg-red-50 text-red-800 border-red-200"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <StatPill
                label="Manager Type"
                value={managerPrediction.archetype}
                color="bg-purple-50 text-purple-800 border-purple-200"
              />
              <StatPill
                label="Status"
                value={managerPrediction.managerStatus || "—"}
                color="bg-amber-50 text-amber-800 border-amber-200"
              />
              <StatPill
                label="Recent Form"
                value={formLabel(managerPrediction.recentForm)}
                color="bg-indigo-50 text-indigo-800 border-indigo-200"
              />
              <StatPill
                label="Trend"
                value={trendLabel(managerPrediction.trendScore)}
                color="bg-cyan-50 text-cyan-800 border-cyan-200"
              />
            </div>
          </div>
        )}

        {/* Career history */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-600">
                <th className="py-2 px-2">Season</th>
                <th className="py-2 px-2">Division</th>
                <th className="py-2 px-2">Pos</th>
                <th className="py-2 px-2">Team</th>
                <th className="py-2 px-2">Pts</th>
                <th className="py-2 px-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
  const winner = winners.has(
    playoffWinnerKey(r.season, r.division, r.team)
  );

  const isFinalManager = isOutcomeManager(r, name);
  const notes = [];

                if (isFinalManager && isChampion(r.position)) {
  if (isTitlePromo(r.division, r.position)) {
    notes.push("Promoted as Champions");
  } else {
    notes.push("Champions");
  }
}

if (isFinalManager && isAutoPromoPos(r.division, r.position)) {
  notes.push("Auto-Promoted");
}

if (isFinalManager && isPlayoffBand(r.division, r.position) && winner) {
  notes.push("Playoff Winner (Promoted)");
}

if (isFinalManager && isRelegated(r.division, r.position)) {
  notes.push(r.tookOver ? "Relegated (took over during the season, not on their record)" : "Relegated");
}

if (isFinalManager && isAutoSacked(r.season, r.position)) {
  notes.push(r.tookOver ? "Bottom three (took over during the season, not on their record)" : "Auto-Sacked");
}

                const badge = posBadge({
  season: r.season,
  division: r.division,
  position: r.position,
  isFinalManager,
  tookOver: r.tookOver,
  isPlayoffWinner:
    isFinalManager &&
    isPlayoffBand(r.division, r.position) &&
    winner,
});

                return (
                  <tr key={i} className="border-t">
                    <td className="py-2 px-2">S{r.season}</td>
                    <td className="py-2 px-2">D{r.division}</td>
                    <td className="py-2 px-2">
                      <span
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold ${badge.bg} ${badge.text} mr-2`}
                        title={notes.join(" • ")}
                      >
                        {badge.content}
                      </span>
                      {r.position}
                    </td>
                    <td className="py-2 px-2">{r.team}</td>
                    <td className="py-2 px-2">{r.points}</td>
                    <td className="py-2 px-2">{notes.join(" • ") || "—"}</td>
                  </tr>
                );
              })}

              {!rows.length && (
                <tr>
                  <td className="py-4 px-2 text-gray-500" colSpan={6}>
                    No rows for this manager.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Search / filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            className="w-full pl-9 pr-3 py-2 border rounded-lg"
            placeholder="Search managers… (e.g., Kennedy or Marsden)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="px-3 py-2 border rounded-lg"
          value={selectedManager}
          onChange={(e) => setSelectedManager(e.target.value)}
        >
          <option value="">All managers</option>
          {managerNames.map((n) => (
            <option key={n} value={n}>
              {n || "???"}
            </option>
          ))}
        </select>

        <select
          value={managerFilter}
          onChange={(e) => setManagerFilter(e.target.value)}
          className="px-3 py-2 border rounded-lg"
        >
          <option value="current">Current Managers</option>
          <option value="recent">Last 5 Seasons</option>
          <option value="all">All-Time Archive</option>
        </select>
      </div>

      {/* Cards */}
      <div className="grid gap-6">
        {visibleManagers.map((n) => (
          <ManagerCard key={n || "unknown"} name={n} />
        ))}

        {!visibleManagers.length && (
          <div className="text-center text-gray-500 py-12">
            No managers match your search.
          </div>
        )}
      </div>
    </div>
  );
};

export default ManagerProfiles;