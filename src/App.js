// src/App.js
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { loadHonoursTables } from "./data/honoursSource";
import { buildCupHonours } from "./data/cupHonours";

import Charts from "./Charts";
import ManagerProfilesTab from "./components/ManagerProfilesTab";
import ManagerRankingsTab from "./components/ManagerRankingsTab";
import Winners from "./Winners";
import HistoryChartModal from "./components/HistoryChartModal";
import ArchiveNavigation from "./components/ArchiveNavigation";
import StatsImporter from "./StatsImporter";
import SearchTab from "./components/SearchTab";
import LeagueTableTab from "./components/LeagueTableTab";
import InsightsTab from "./components/InsightsTab";
import ArchiveFooter from "./components/ArchiveFooter";
import ArchiveHeroHeader from "./components/ArchiveHeroHeader";
import ArchiveControls from "./components/ArchiveControls";
import ManagerAnalyticsRoute from "./components/ManagerAnalyticsRoute";
import LiveSeasonBanner from "./components/LiveSeasonBanner";
import { buildSyncSeasonRows, formatSeasonStart } from "./data/liveSeason";
import { indexClubSpells, spellsFor as clubSpellsFor, tookOverDuring } from "./data/clubSpells";
import { getArchiveWorld, worldQuery } from "./config/world";
import { tabsForWorld } from "./config/archiveTabs";

// Chosen once per page load: switching world reloads the page (?world=regen).
const WORLD = getArchiveWorld();

// League history rows from Sync (netlify/functions/league-history.js) in the
// Full History sheet's shape: Top 100 Regen's whole history, live season included.
// The live season counts as settled only once every club has played 38.
export const historyRowsFromSync = (rows = []) => {
  const liveRows = rows.filter((row) => row.is_live);
  const liveComplete = liveRows.length > 0 && liveRows.every((row) => Number(row.played) >= 38);
  return rows.map((row) => ({
    season: String(row.season ?? ""),
    division: String(row.division ?? ""),
    position: String(row.position ?? ""),
    team: String(row.team ?? "").trim(),
    played: String(row.played ?? ""),
    won: String(row.won ?? ""),
    drawn: String(row.drawn ?? ""),
    lost: String(row.lost ?? ""),
    goals_for: String(row.goals_for ?? ""),
    goals_against: String(row.goals_against ?? ""),
    goal_difference: String(row.goal_difference ?? ""),
    points: String(row.points ?? ""),
    start_date: formatSeasonStart(row.season_start),
    manager: String(row.manager ?? "").trim(),
    ...(row.is_live ? { live: true, inProgress: !liveComplete } : {}),
  }));
};

/* =========================
   Helpers & Status Logic
   ========================= */
const numeric = (x) => (Number.isFinite(parseInt(x, 10)) ? parseInt(x, 10) : 0);

const isChampion = (pos) => parseInt(pos || 0, 10) === 1;
const isD1UCL = (div, pos) =>
  parseInt(div || 0, 10) === 1 && parseInt(pos || 0, 10) >= 2 && parseInt(pos || 0, 10) <= 4;
const isD1Shield = (div, pos) =>
  parseInt(div || 0, 10) === 1 && parseInt(pos || 0, 10) >= 5 && parseInt(pos || 0, 10) <= 10;
const isAutoPromo = (div, pos) => {
  const d = parseInt(div || 0, 10),
    p = parseInt(pos || 0, 10);
  return d >= 2 && d <= 5 && (p === 2 || p === 3);
};
const isPlayoffBand = (div, pos) => {
  const d = parseInt(div || 0, 10),
    p = parseInt(pos || 0, 10);
  return d >= 2 && d <= 5 && p >= 4 && p <= 7;
};
const isRelegated = (div, pos) => {
  const d = parseInt(div || 0, 10),
    p = parseInt(pos || 0, 10);
  return d >= 1 && d <= 4 && p >= 17 && p <= 20;
};
const isAutoSacked = (pos) => {
  const p = parseInt(pos || 0, 10);
  return p >= 18 && p <= 20;
};


const canonicalManagerName = (name) =>
  String(name || "").trim();  



  

// normalization for winners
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


// small UI helpers


const DataPlaceholder = () => (
  <div className="bg-white rounded-xl shadow p-8 text-center text-gray-500">
    Loading data…
  </div>
);

// pill/tag helpers
const getTeamTags = (position, division, team, season, playoffWinnersSet) => {
  const tags = [];
  if (isChampion(position))
    tags.push({
      label: "Champions",
      style: "bg-yellow-100 text-yellow-800 border border-yellow-300",
    });
  if (isD1UCL(division, position))
    tags.push({
      label: "SMFA Champions Cup",
      style: "bg-purple-100 text-purple-800 border border-purple-300",
    });
  if (isD1Shield(division, position))
    tags.push({
      label: "SMFA Shield",
      style: "bg-indigo-100 text-indigo-800 border border-indigo-300",
    });
  if (isAutoPromo(division, position))
    tags.push({
      label: "Auto-Promoted",
      style: "bg-green-100 text-green-800 border border-green-300",
    });
  if (isPlayoffBand(division, position))
    tags.push({
      label: "Playoffs",
      style: "bg-blue-100 text-blue-800 border border-blue-300",
    });
  if (isRelegated(division, position))
    tags.push({
      label: "Relegated",
      style: "bg-red-100 text-red-800 border border-red-300",
    });
  if (isAutoSacked(position))
    tags.push({
      label: "Auto-Sacked",
      style: "bg-rose-200 text-rose-900 border border-rose-400",
    });

  // playoff winner promoted (from winners sheet)
  if (playoffWinnersSet?.has(playoffWinnerKey(season, division, team))) {
    tags.push({
      label: "Playoff Winner (Promoted)",
      style: "bg-emerald-100 text-emerald-800 border border-emerald-300",
    });
  }

  return tags;
};

const getPositionBadge = (position, division, team, season, playoffWinnersSet) => {
  if (isAutoSacked(position)) return { bg: "bg-rose-600", text: "text-white", icon: "⛔" };
  if (isRelegated(division, position)) return { bg: "bg-red-600", text: "text-white", icon: "⬇️" };
  if (isChampion(position)) return { bg: "bg-yellow-500", text: "text-white", icon: "👑" };
  if (isAutoPromo(division, position)) return { bg: "bg-green-600", text: "text-white", icon: "⬆️" };
  if (isPlayoffBand(division, position) &&
    playoffWinnersSet?.has(playoffWinnerKey(season, division, team)))
    return { bg: "bg-green-600", text: "text-white", icon: "⬆️" };
  if (isD1UCL(division, position)) return { bg: "bg-purple-600", text: "text-white", icon: "🏆" };
  if (isD1Shield(division, position)) return { bg: "bg-indigo-600", text: "text-white", icon: "🛡️" };
  return { bg: "bg-gray-200", text: "text-gray-800", icon: "" };
};

const getRowStyling = (position, division) => {
  if (isChampion(position)) return "bg-yellow-50";
  if (isAutoPromo(division, position)) return "bg-green-50";
  if (isRelegated(division, position)) return "bg-red-50";
  if (isPlayoffBand(division, position)) return "bg-blue-50";
  if (isAutoSacked(position)) return "bg-rose-50";
  return "bg-white";
};

/* =========================
   Main component
   ========================= */
const Top100Archive = () => {
  // core UI state
  const [activeTab, setActiveTab] = useState("search");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSeason, setSelectedSeason] = useState("25");
  const [selectedDivision, setSelectedDivision] = useState("1");
  const [sortBy, setSortBy] = useState("position");
  const [allPositionData, setAllPositionData] = useState([]);
  const [sheetPositionData, setSheetPositionData] = useState([]);
  const [liveSeasonRows, setLiveSeasonRows] = useState([]);
  // Mid-season manager changes, by club-season (from the managers' Soccer Manager profiles).
  const [clubSpells, setClubSpells] = useState(() => new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [showEventIcons, setShowEventIcons] = useState(true);
  const [historyChart, setHistoryChart] = useState(null);  
  const [comparisonManagers, setComparisonManagers] = useState([]);

  const spellsOf = (season, club) => clubSpellsFor(clubSpells, season, club);

  const buildClubTrajectory = (clubName) =>
  allPositionData
    .filter((r) => r.team === clubName)
    .sort((a, b) => Number(a.season) - Number(b.season))
    .map((r) => makeHistoryPoint(r, { spells: spellsOf(r.season, r.team) }));




        
  const openClubChart = (clubName) => {
    setHistoryChart({
      cupsFor: { kind: "club", name: clubName },
      title: `${clubName} trajectory`,
      subtitle: "Overall Top 100 league rank by season",
      data: buildClubTrajectory(clubName),
    });
  };

const managerMatches = (rawManager, managerName) =>
  String(rawManager || "")
    .split("/")
    .map((m) => m.trim())
    .includes(managerName);

const buildManagerCareer = (managerName) => {
  let previousClub = null;

  return allPositionData
    .filter((r) => managerMatches(r.manager, managerName))
    .sort((a, b) => {
      const seasonDiff = Number(a.season) - Number(b.season);
      if (seasonDiff !== 0) return seasonDiff;

      const nextSeason = String(Number(a.season) + 1);

      const aContinuesNextSeason = allPositionData.some(
        (r2) =>
          String(r2.season) === nextSeason &&
          managerMatches(r2.manager, managerName) &&
          r2.team === a.team
      );

      const bContinuesNextSeason = allPositionData.some(
        (r2) =>
          String(r2.season) === nextSeason &&
          managerMatches(r2.manager, managerName) &&
          r2.team === b.team
      );

      if (aContinuesNextSeason && !bContinuesNextSeason) return 1;
      if (!aContinuesNextSeason && bContinuesNextSeason) return -1;

      return Number(a.division) - Number(b.division);
    })
    .map((r) => {
      const clubChanged = previousClub && previousClub !== r.team;
      

      previousClub = r.team;

      return makeHistoryPoint(r, {
  eventLabel: clubChanged ? r.team : "",
});
    });
};

const buildManagerSummary = (careerData) => {
  if (!careerData.length) return null;

  const clubs = [...new Set(careerData.map((r) => r.club))];
  const ranks = careerData.map((r) => r.globalRank).filter(Number.isFinite);

  return {
    seasons: careerData.length,
    clubs: clubs.length,
    clubList: clubs.join(", "),
    bestRank: Math.min(...ranks),
    worstRank: Math.max(...ranks),
    averageRank: Math.round(
      ranks.reduce((total, rank) => total + rank, 0) / ranks.length
    ),
    titles: careerData.filter((r) => r.labels.includes("Champions")).length,
    promotions: careerData.filter(
      (r) =>
        r.labels.includes("Auto-promoted") ||
        r.labels.includes("Playoff winners")
    ).length,
    relegations: careerData.filter((r) =>
      r.labels.includes("Relegated")
    ).length,
    sackings: careerData.filter((r) =>
      r.labels.includes("Auto-sacked")
    ).length,
  };
};

const openManagerChart = (managerName) => {
  const data = buildManagerCareer(managerName);

  setHistoryChart({
    cupsFor: { kind: "manager", name: managerName },
    title: `${managerName} career`,
    subtitle: "Manager career rank by season",
    data,
    summary: buildManagerSummary(data),
  });
};

const toggleComparisonManager = (managerName) => {
  setComparisonManagers((current) =>
    current.includes(managerName)
      ? current.filter((m) => m !== managerName)
      : [...current, managerName].slice(0, 4)
  );
};

const buildManagerComparison = (managerNames) => {
  const seasons = [...new Set(allPositionData.map((r) => `S${r.season}`))]
    .sort((a, b) => Number(a.replace("S", "")) - Number(b.replace("S", "")));

  return seasons.map((season) => {
    const row = { season };

    managerNames.forEach((managerName) => {
      const match = allPositionData.find(
        (r) =>
          managerMatches(r.manager, managerName) &&
          `S${r.season}` === season
      );

      if (match) {
        const rank =
          ((Number(match.division) - 1) * 20) + Number(match.position);

        row[managerName] = rank;
        row[`${managerName}_club`] = match.team;
        row[`${managerName}_division`] = Number(match.division);
        row[`${managerName}_position`] = Number(match.position);
        row[`${managerName}_points`] = Number(match.points);
        row[`${managerName}_labels`] = getHistoryLabels(match);
      }
    });

    return row;
  });
};

const openManagerComparisonChart = () => {
  setHistoryChart({
    title: "Manager comparison",
    subtitle: comparisonManagers.join(" vs "),
    data: buildManagerComparison(comparisonManagers),
    series: comparisonManagers.map((managerName) => ({
      dataKey: managerName,
      label: managerName,
    })),
  });
};



  // winners set
  const [playoffWinnersSet, setPlayoffWinnersSet] = useState(null);
  // Cup honours (everything but league titles and play-offs) for profiles.
  const [cupHonours, setCupHonours] = useState(null);

const getHistoryLabels = (r) => {
  const labels = [];

  if (isChampion(r.position)) labels.push("Champions");
  if (isAutoPromo(r.division, r.position)) labels.push("Auto-promoted");

  if (
    isPlayoffBand(r.division, r.position) &&
    playoffWinnersSet?.has(playoffWinnerKey(r.season, r.division, r.team))
  ) {
    labels.push("Playoff winners");
  }

  if (isRelegated(r.division, r.position)) labels.push("Relegated");
  if (isAutoSacked(r.position)) labels.push("Auto-sacked");
  if (isD1UCL(r.division, r.position)) labels.push("SMFA Champions Cup");
  if (isD1Shield(r.division, r.position)) labels.push("SMFA Shield");

  return labels;
};

const makeHistoryPoint = (r, extra = {}) => ({
  season: `S${r.season}`,
  club: r.team,
  manager: r.manager,
  division: Number(r.division),
  position: Number(r.position),
  points: Number(r.points),
  played: Number(r.played),
  won: Number(r.won),
  drawn: Number(r.drawn),
  lost: Number(r.lost),
  goalDifference: Number(r.goal_difference),
  globalRank: ((Number(r.division) - 1) * 20) + Number(r.position),
  labels: getHistoryLabels(r),
  ...extra,
});


const buildMostClubsManaged = () => {
  const managerClubs = {};

  allPositionData.forEach((row) => {
    if (!row.manager || !row.team || !row.season) return;

    String(row.manager)
      .split("/")
      .map((name) => canonicalManagerName(name.trim()))
      .filter(Boolean)
      .forEach((managerName) => {
        if (!managerClubs[managerName]) {
          managerClubs[managerName] = {
            manager: managerName,
            clubs: new Set(),
            seasons: new Set(),
          };
        }

        managerClubs[managerName].clubs.add(row.team);
        managerClubs[managerName].seasons.add(String(row.season));
      });
  });

  return Object.values(managerClubs)
    .map((row) => ({
      manager: row.manager,
      clubCount: row.clubs.size,
      clubs: [...row.clubs].sort().join(", "),
      seasons: row.seasons.size,
    }))
    .sort((a, b) => {
      if (b.clubCount !== a.clubCount) return b.clubCount - a.clubCount;
      return b.seasons - a.seasons;
    });
};


  // hash -> tab sync
  useEffect(() => {
    const apply = () => {
      const h = window.location.hash.replace("#", "");
      // A Top 100-only tab named in a Regen link falls back to Search.
      if (h) setActiveTab(tabsForWorld(WORLD).some((tab) => tab.id === h) || h === "import" ? h : "search");
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);

  // env
  const SHEET_ID = process.env.REACT_APP_SHEET_ID;
  const API_KEY = process.env.REACT_APP_GOOGLE_API_KEY;
  const SHEET_RANGE = "Full History!A:R";

  /* =========================
     Load main league data
     ========================= */
  const loadFromGoogleSheets = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (!WORLD.sheet) {
      try {
        const response = await fetch(`/.netlify/functions/league-history?${worldQuery(WORLD)}`);
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || `league history ${response.status}`);
        const rows = historyRowsFromSync(Array.isArray(body.rows) ? body.rows : []);
        if (!rows.length) throw new Error(`No ${WORLD.name} seasons yet.`);
        setSheetPositionData(rows);
        setDataLoaded(true);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
      return;
    }
    try {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        SHEET_ID
      )}/values/${encodeURIComponent(SHEET_RANGE)}?key=${encodeURIComponent(API_KEY)}`;

      const response = await fetch(url);
      if (!response.ok) throw new Error(`API error ${response.status}`);
      const data = await response.json();
      if (!data.values) throw new Error("No data returned");

// --- build a header index once
const [headerRow, ...rows] = data.values;
const H = headerRow.map(h => String(h || '').trim().toLowerCase());
const find = (...opts) => {
  for (const o of opts) {
    const i = H.indexOf(String(o).toLowerCase());
    if (i >= 0) return i;
  }
  return -1;
};
const get = (row, i) => (i == null || i < 0 ? '' : String(row[i] ?? '').trim());

// indices (robust to column shuffles / renames)
const iSeason     = find('season');
const iDivision   = find('division', 'div');
const iPosition   = find('position', 'pos');
const iTeam       = find('team', 'club');

const iPlayed     = find('p', 'played');
const iWon        = find('w', 'won');
const iDrawn      = find('d', 'drawn');
const iLost       = find('l', 'lost');
const iGF         = find('gf', 'goals for', 'goals_for');
const iGA         = find('ga', 'goals against', 'goals_against');
const iGD         = find('gd', 'goal difference', 'goal_difference');
const iPts        = find('pts', 'points');

// Start date split across two columns (month + year)
const iStartMonth = find('start month', 'month', 'start date (month)');
const iStartYear  = find('start year',  'year',  'start date (year)');

// Manager
const iManager    = find('manager', 'manager name');

const formatted = rows
  .filter(r => r && r.length)
  .map(row => {
    const startMonth = get(row, iStartMonth);
    const startYear  = get(row, iStartYear);
    const start_date = [startMonth, startYear].filter(Boolean).join(' '); // e.g., "Aug 15" or "Aug 2015"

    return {
      season:          get(row, iSeason),
      division:        get(row, iDivision),
      position:        get(row, iPosition),
      team:            get(row, iTeam),
      played:          get(row, iPlayed),
      won:             get(row, iWon),
      drawn:           get(row, iDrawn),
      lost:            get(row, iLost),
      goals_for:       get(row, iGF),
      goals_against:   get(row, iGA),
      goal_difference: get(row, iGD),
      points:          get(row, iPts),
      start_date,                        // ← composed from month + year
      manager:         get(row, iManager),
    };
  });

setSheetPositionData(formatted);
setDataLoaded(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [API_KEY, SHEET_ID, SHEET_RANGE]);

  /* =========================
     Load playoff winners
     ========================= */
  const loadWinners = useCallback(async () => {
    try {
      // Game competitions from Soccer Manager Sync over the winners sheet.
      const tables = await loadHonoursTables();
      setCupHonours(buildCupHonours(tables));
      const values = tables.clubs;
      if (!values?.length) return;

      const [headers, ...rows] = values;
      const hNorm = headers.map((h) => String(h || "").trim().toLowerCase());


      const ixSeason = hNorm.findIndex((h) => h === "season");
      if (ixSeason === -1) return;

      const playoffCols = hNorm
        .map((h, i) => ({ h, i }))
        .filter(({ h }) => /division\s*([2-5])\s*play-?off/.test(h));

      const set = new Set();
      for (const row of rows) {
        const season = row[ixSeason];
        if (!season) continue;
        for (const { h, i } of playoffCols) {
          const winner = row[i];
          if (!winner) continue;
          const m = /division\s*([2-5])\s*play-?off/.exec(h);
          const div = m ? m[1] : null;
          if (!div) continue;
          set.add(playoffWinnerKey(season, div, winner));
        }
      }
      setPlayoffWinnersSet(set);
    } catch {
      // fail-soft
    }
  }, []);

  // kick off loads
  useEffect(() => {
    loadFromGoogleSheets();
    loadWinners();
  }, [loadFromGoogleSheets, loadWinners]);

  // Who managed each club when the manager changed during a season.
  useEffect(() => {
    let live = true;
    fetch(`/.netlify/functions/club-spells?${worldQuery(WORLD)}`)
      .then((res) => (res.ok ? res.json() : { spells: [] }))
      .then((body) => {
        if (live) setClubSpells(indexClubSpells(Array.isArray(body.spells) ? body.spells : []));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Seasons the sheet does not have, from Sync's league history: finished seasons with
  // their own managers and start dates, and the season being played.
  useEffect(() => {
    // Top 100 Regen's whole history already comes from its league history.
    if (!WORLD.sheet) return undefined;
    let live = true;
    fetch(`/.netlify/functions/league-history?${worldQuery(WORLD)}`)
      .then((res) => (res.ok ? res.json() : { rows: [] }))
      .then((body) => {
        if (live) setLiveSeasonRows(historyRowsFromSync(Array.isArray(body.rows) ? body.rows : []));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const liveSeasonData = useMemo(
    () => buildSyncSeasonRows(liveSeasonRows, sheetPositionData),
    [liveSeasonRows, sheetPositionData]
  );

  // Rows whose manager took over during the season are marked (tookOver): rulebook 3.1 says that
  // season's finish never counts against them, so no sacking or relegation on their record.
  useEffect(() => {
    setAllPositionData([...sheetPositionData, ...liveSeasonData].map((row) => (
      tookOverDuring(clubSpells, row) ? { ...row, tookOver: true } : row
    )));
  }, [sheetPositionData, liveSeasonData, clubSpells]);

/* =========================
     Derived lists & filters
     ========================= */
  const availableSeasons = useMemo(
    () =>
      [...new Set(allPositionData.map((r) => (r.season || "").trim()))]
        .filter(Boolean)
        .sort((a, b) => b.localeCompare(a)),
    [allPositionData]
  );

  // Top 100 Regen opens on its newest season (by number: "9" sorts after "11" as
  // text); Top 100 keeps S25 as before. A season that isn't there falls back too.
  const regenSeasonChosen = useRef(false);
  useEffect(() => {
    if (!availableSeasons.length) return;
    const newest = String(Math.max(...availableSeasons.map(Number).filter(Number.isFinite)));
    if (!WORLD.sheet && !regenSeasonChosen.current) {
      regenSeasonChosen.current = true;
      setSelectedSeason(newest);
    } else if (!availableSeasons.includes(selectedSeason)) {
      setSelectedSeason(newest);
    }
  }, [availableSeasons, selectedSeason]);

  const availableDivisions = useMemo(
    () =>
      [
        ...new Set(
          allPositionData
            .filter((r) => (r.season || "").trim() === (selectedSeason || "").trim())
            .map((r) => (r.division || "").trim())
        ),
      ]
        .filter(Boolean)
        .sort(),
    [allPositionData, selectedSeason]
  );

  const getFilteredData = useCallback(
    (season = null, division = null, sortOrder = "position") => {
      let filtered = [...allPositionData];
      if (season)
        filtered = filtered.filter((r) => (r.season || "").trim() === (season || "").trim());
      if (division)
        filtered = filtered.filter((r) => (r.division || "").trim() === (division || "").trim());

      switch (sortOrder) {
        case "points":
          return filtered.sort((a, b) => numeric(b.points) - numeric(a.points));
        case "team":
          return filtered.sort((a, b) => a.team.localeCompare(b.team));
        case "manager":
          return filtered.sort((a, b) => (a.manager || "").localeCompare(b.manager || ""));
        case "division":
          return filtered.sort((a, b) => {
            const d = parseInt(a.division || 0, 10) - parseInt(b.division || 0, 10);
            return d !== 0 ? d : parseInt(a.position || 0, 10) - parseInt(b.position || 0, 10);
          });
        case "position":
        default:
          return filtered.sort(
            (a, b) => parseInt(a.position || 0, 10) - parseInt(b.position || 0, 10)
          );
      }
    },
    [allPositionData]
  );

  /* =========================
     Leaders, Records, Thresholds
     ========================= */
  const countBy = (arr, keyGetter) => {
    const map = new Map();
    for (const item of arr) {
      const key = keyGetter(item);
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return [...map.entries()]
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  };

  const leaders = useMemo(() => {
    // An unfinished live season has no titles, promotions or sackings yet.
    const settledRows = allPositionData.filter((r) => !r.inProgress);
    const rowsTitles = settledRows.filter((r) => isChampion(r.position));

    // promotions: auto + playoff winners
    const promos = [];
    for (const r of settledRows) {
      if (isAutoPromo(r.division, r.position)) {
        promos.push(r);
        continue;
      }
      if (
        isPlayoffBand(r.division, r.position) &&
        playoffWinnersSet?.has(playoffWinnerKey(r.season, r.division, r.team))
      ) {
        promos.push(r);
      }
    }

    const rowsReleg = settledRows.filter((r) => isRelegated(r.division, r.position));
    const rowsSack = settledRows.filter((r) => isAutoSacked(r.position));

    const byTeam = {
      titles: countBy(rowsTitles, (r) => r.team),
      promotions: countBy(promos, (r) => r.team),
      relegations: countBy(rowsReleg, (r) => r.team),
      sackings: countBy(rowsSack, (r) => r.team),
    };
    const byManager = {
      titles: countBy(rowsTitles, (r) => r.manager),
      promotions: countBy(promos, (r) => r.manager),
      relegations: countBy(rowsReleg, (r) => r.manager),
      sackings: countBy(rowsSack, (r) => r.manager),
    };
    return { byTeam, byManager };
  }, [allPositionData, playoffWinnersSet]);

  const buildRecords = useCallback(
    (metric = "points", group = "team", order = "desc", seasonFilter, divisionFilter) => {
      const rows = getFilteredData(seasonFilter || null, divisionFilter || null, "position");
      const withMetric = rows.map((r) => ({
        ...r,
        value:
          metric === "points"
            ? numeric(r.points)
            : metric === "gf"
            ? numeric(r.goals_for)
            : metric === "ga"
            ? numeric(r.goals_against)
            : metric === "gd"
            ? numeric(r.goal_difference)
            : 0,
      }));
      withMetric.sort((a, b) => (order === "asc" ? a.value - b.value : b.value - a.value));

      const keyFn =
        group === "team"
          ? (r) => r.team
          : group === "manager"
          ? (r) => r.manager
          : group === "season"
          ? (r) => r.season
          : group === "division"
          ? (r) => r.division
          : group === "position"
          ? (r) => r.position
          : () => "";

      const seen = new Set();
      const result = [];
      for (const r of withMetric) {
        const k = keyFn(r);
        if (!k) continue;
        if (seen.has(k)) continue;
        seen.add(k);
        result.push(r);
        if (result.length >= 50) break;
      }
      return result;
    },
    [getFilteredData]
  );

  const computeThresholds = useMemo(() => {
    const bySeasonDiv = new Map();
    for (const r of allPositionData) {
      const season = (r.season || "").trim();
      const division = (r.division || "").trim();
      const key = `${season}|${division}`;
      if (!bySeasonDiv.has(key)) bySeasonDiv.set(key, []);
      bySeasonDiv.get(key).push(r);
    }

    const acc = {
      win: new Map(),
      autoPromo: new Map(),
      playoffs: new Map(),
      avoidReleg: new Map(),
      avoidSack: new Map(),
    };

    const push = (m, div, pts) => {
      const d = (div || "").trim();
      if (!d) return;
      const p = numeric(pts);
      if (!m.has(d)) m.set(d, []);
      m.get(d).push(p);
    };

    for (const [key, rows] of bySeasonDiv.entries()) {
      const [, div] = key.split("|");
      const d = parseInt(div || 0, 10);
      const byPos = new Map();
      for (const r of rows) byPos.set(parseInt(r.position || 0, 10), r);

      if (byPos.has(1)) push(acc.win, div, byPos.get(1).points);
      if (d >= 2 && d <= 5 && byPos.has(3)) push(acc.autoPromo, div, byPos.get(3).points);
      if (d >= 2 && d <= 5 && byPos.has(7)) push(acc.playoffs, div, byPos.get(7).points);
      if (d >= 1 && d <= 4 && byPos.has(16)) push(acc.avoidReleg, div, byPos.get(16).points);
      if (byPos.has(17)) push(acc.avoidSack, div, byPos.get(17).points);
    }

    const summarize = (m) => {
      const out = [];
      for (const [div, arr] of m.entries()) {
        if (!arr.length) continue;
        const min = Math.min(...arr);
        const max = Math.max(...arr);
        const avg = Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * 10) / 10;
        out.push({ division: div, min, avg, max, samples: arr.length });
      }
      return out.sort((a, b) => parseInt(a.division, 10) - parseInt(b.division, 10));
    };

    return {
      win: summarize(acc.win),
      autoPromo: summarize(acc.autoPromo),
      playoffs: summarize(acc.playoffs),
      avoidReleg: summarize(acc.avoidReleg),
      avoidSack: summarize(acc.avoidSack),
    };
  }, [allPositionData]);

  const thresholdHistory = useMemo(() => {
    const bySeasonDiv = new Map();
    for (const r of allPositionData) {
      const season = (r.season || "").trim();
      const division = (r.division || "").trim();
      if (!season || !division) continue;
      const key = `${season}|${division}`;
      if (!bySeasonDiv.has(key)) bySeasonDiv.set(key, []);
      bySeasonDiv.get(key).push(r);
    }
    const out = { win: [], autoPromo: [], playoffs: [], avoidReleg: [], avoidSack: [] };
    const push = (arr, season, division, posRow) => {
      if (!posRow) return;
      arr.push({ season, division, points: numeric(posRow.points) });
    };
    for (const [key, rows] of bySeasonDiv.entries()) {
      const [season, division] = key.split("|");
      const d = parseInt(division, 10);
      const byPos = new Map();
      rows.forEach((r) => byPos.set(parseInt(r.position || 0, 10), r));
      push(out.win, season, division, byPos.get(1));
      if (d >= 2 && d <= 5) push(out.autoPromo, season, division, byPos.get(3));
      if (d >= 2 && d <= 5) push(out.playoffs, season, division, byPos.get(7));
      if (d >= 1 && d <= 4) push(out.avoidReleg, season, division, byPos.get(16));
      push(out.avoidSack, season, division, byPos.get(17));
    }
    return out;
  }, [allPositionData]);

  /* =========================
     Inline UI Components
     ========================= */


  const [leadersView, setLeadersView] = useState("team");
  const [recordsMetric, setRecordsMetric] = useState("points");
  const [recordsGroup, setRecordsGroup] = useState("team");
  const [recordsOrder, setRecordsOrder] = useState("desc");
  const [recordsSeason, setRecordsSeason] = useState("");
  const [recordsDivision, setRecordsDivision] = useState("");

  const recordRows = useMemo(
    () =>
      buildRecords(
        recordsMetric,
        recordsGroup,
        recordsOrder,
        recordsSeason || null,
        recordsDivision || null
      ),
    [buildRecords, recordsMetric, recordsGroup, recordsOrder, recordsSeason, recordsDivision]
  );



  return (
    <>
      <div className="min-h-screen bg-gray-50">
        {/* Hero Header */}
        <ArchiveHeroHeader
  world={WORLD}
  loading={loading}
  error={error}
  dataLoaded={dataLoaded}
/>
      {/* Navigation */}
<ArchiveNavigation activeTab={activeTab} setActiveTab={setActiveTab} tabs={tabsForWorld(WORLD)} />

{/* Main Content */}
<div className="max-w-7xl mx-auto px-6 py-8">
  <LiveSeasonBanner rows={liveSeasonData} />
  <ArchiveControls
  activeTab={activeTab}
  searchTerm={searchTerm}
  setSearchTerm={setSearchTerm}
  dataLoaded={dataLoaded}
  availableSeasons={availableSeasons}
  selectedSeason={selectedSeason}
  setSelectedSeason={setSelectedSeason}
  availableDivisions={availableDivisions}
  selectedDivision={selectedDivision}
  setSelectedDivision={setSelectedDivision}
  allPositionData={allPositionData}
  worldSlug={WORLD.slug}
/>


        {/* Content sections */}
        {activeTab === "search" &&
  (dataLoaded ? (
    <SearchTab
      allPositionData={allPositionData}
      searchTerm={searchTerm}
      numeric={numeric}
      getTeamTags={getTeamTags}
      getPositionBadge={getPositionBadge}
      getRowStyling={getRowStyling}
      playoffWinnersSet={playoffWinnersSet}
      comparisonManagers={comparisonManagers}
      openManagerComparisonChart={openManagerComparisonChart}
      setComparisonManagers={setComparisonManagers}
      openClubChart={openClubChart}
      openManagerChart={openManagerChart}
      toggleComparisonManager={toggleComparisonManager}
      spellsOf={spellsOf}
    />
  ) : (
    <DataPlaceholder />
  ))}
        {activeTab === "tables" &&
  (dataLoaded ? (
    <LeagueTableTab
      getFilteredData={getFilteredData}
      selectedSeason={selectedSeason}
      selectedDivision={selectedDivision}
      sortBy={sortBy}
      setSortBy={setSortBy}
      getTeamTags={getTeamTags}
      getPositionBadge={getPositionBadge}
      getRowStyling={getRowStyling}
      playoffWinnersSet={playoffWinnersSet}
      numeric={numeric}
    />
  ) : (
    <DataPlaceholder />
  ))}
        {activeTab === "insights" &&
  (dataLoaded ? (
    <InsightsTab
      buildMostClubsManaged={buildMostClubsManaged}
      leaders={leaders}
      leadersView={leadersView}
      setLeadersView={setLeadersView}
      recordsMetric={recordsMetric}
      setRecordsMetric={setRecordsMetric}
      recordsGroup={recordsGroup}
      setRecordsGroup={setRecordsGroup}
      recordsOrder={recordsOrder}
      setRecordsOrder={setRecordsOrder}
      recordsSeason={recordsSeason}
      setRecordsSeason={setRecordsSeason}
      recordsDivision={recordsDivision}
      setRecordsDivision={setRecordsDivision}
      availableSeasons={availableSeasons}
      recordRows={recordRows}
      computeThresholds={computeThresholds}
    />
  ) : (
    <DataPlaceholder />
  ))}
        {activeTab === "charts" &&
          (dataLoaded ? <Charts thresholdHistory={thresholdHistory} /> : <DataPlaceholder />)}
        {activeTab === "managers" &&
          (dataLoaded ? (
            <ManagerProfilesTab allPositionData={allPositionData} winnersSet={playoffWinnersSet} cupHonours={cupHonours} />
          ) : (
            <DataPlaceholder />
          ))}
      {activeTab === "manager-rankings" && <ManagerRankingsTab />}
      {activeTab === "honours" && <Winners />}
      {activeTab === "import" && <StatsImporter />}
{activeTab === "manager-analytics" &&
  (dataLoaded ? (
    <ManagerAnalyticsRoute archiveRows={allPositionData} />
  ) : (
    <DataPlaceholder />
  ))}
      </div>

      {/* Footer */}
<ArchiveFooter />
    </div>

    <HistoryChartModal
      isOpen={!!historyChart}
      onClose={() => setHistoryChart(null)}
      title={historyChart?.title}
      subtitle={historyChart?.subtitle}
      data={
        // A club's spells come from the current index, so a chart opened before they loaded fills in.
        historyChart?.cupsFor?.kind === "club"
          ? (historyChart.data || []).map((point) => ({ ...point, spells: spellsOf(String(point.season).replace(/^S/, ""), point.club) }))
          : historyChart?.data || []
      }
      series={historyChart?.series}
      summary={historyChart?.summary}
      cupHonours={
        cupHonours && historyChart?.cupsFor
          ? historyChart.cupsFor.kind === "club"
            ? cupHonours.forClub(historyChart.cupsFor.name)
            : cupHonours.forManager(
                historyChart.cupsFor.name,
                historyChart.data.map((point) => ({ season: Number(String(point.season).replace(/\D/g, "")), club: point.club }))
              )
          : null
      }
      cupHonoursWith={historyChart?.cupsFor?.kind === "club" ? "manager" : "club"}
      showEventIcons={showEventIcons}
      setShowEventIcons={setShowEventIcons}
    />
  </>
);
};

export default Top100Archive;