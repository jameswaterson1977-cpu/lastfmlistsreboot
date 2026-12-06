"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useReadyArchive } from "@/context/ArchiveContext";
import type { ArchiveIndex } from "@/lib/calc/archiveIndex";
import type { EntityKind } from "@/lib/calc/rankings";
import { buildChartHistory, buildChartRows, buildWeekSlots, CHART_SIZE, mostWeeksAtNumberOne, weekIndexForTs, type ChartRow } from "@/lib/calc/weekly";
import { formatNumber } from "@/lib/format";
import { Artwork } from "@/components/ui/Artwork";
import { EmptyState, PageHeader, Segmented, Skeleton, StatBlock } from "@/components/ui/Controls";
import { useDerived } from "@/components/ui/useDerived";

const KIND_OPTIONS: { id: EntityKind; label: string }[] = [
  { id: "tracks", label: "Tracks" },
  { id: "artists", label: "Artists" },
  { id: "albums", label: "Albums" },
];

function describe(index: ArchiveIndex, kind: EntityKind, id: number) {
  if (kind === "tracks") {
    const t = index.tracks[id];
    return { title: t.name, subtitle: index.artists[t.artistId].name, art: t.art ?? (t.albumId >= 0 ? index.albums[t.albumId].art : null), artist: index.artists[t.artistId].name };
  }
  if (kind === "artists") {
    const a = index.artists[id];
    return { title: a.name, subtitle: null as string | null, art: a.art, artist: a.name };
  }
  const al = index.albums[id];
  return { title: al.title, subtitle: index.artists[al.artistId].name, art: al.art, artist: index.artists[al.artistId].name };
}

function formatWeekRange(start: number, end: number) {
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  const first = new Date(start * 1000);
  const last = new Date(end * 1000 - 86_400_000);
  return `${first.toLocaleDateString("en-GB", opts)} to ${last.toLocaleDateString("en-GB", { ...opts, year: "numeric" })}`;
}

function MovementBadge({ row }: { row: ChartRow }) {
  if (row.movement === "new") return <span className="rounded-[3px] bg-lemon px-1.5 py-0.5 text-xs font-bold">NEW</span>;
  if (row.movement === "re") return <span className="rounded-[3px] bg-wash px-1.5 py-0.5 text-xs font-bold text-muted">RE</span>;
  if (row.movement === "up") return <span className="text-sm font-bold text-cobalt" aria-label={`Up ${row.delta}`}>▲{row.delta}</span>;
  if (row.movement === "down") return <span className="text-sm font-bold text-rose" aria-label={`Down ${-row.delta}`}>▼{-row.delta}</span>;
  return <span className="text-sm text-faint" aria-label="No change">=</span>;
}

export function WeeklyExplorer() {
  const { index, meta } = useReadyArchive();
  const slots = useMemo(() => buildWeekSlots(index), [index]);
  const [kind, setKind] = useState<EntityKind>("tracks");
  const [week, setWeek] = useState(() => Math.max(0, slots.length - 1));
  const [showAll, setShowAll] = useState(false);
  const base = `/u/${encodeURIComponent(meta.username)}`;

  // Ranks every week once (cached); shows a skeleton meanwhile.
  const histories = useDerived(
    () => ({ tracks: buildChartHistory(index, "tracks"), artists: buildChartHistory(index, "artists"), albums: buildChartHistory(index, "albums") }),
    [index],
  );

  if (slots.length === 0) return <EmptyState title="No weeks to show">This archive has no scrobbles.</EmptyState>;
  const slot = slots[Math.min(week, slots.length - 1)];
  const previous = slot.week > 0 ? slots[slot.week - 1] : null;
  const total = slot.hi - slot.lo;
  const prevTotal = previous ? previous.hi - previous.lo : null;

  // Timeline: 104 weeks around the selected one.
  const windowStart = Math.max(0, Math.min(slot.week - 52, slots.length - 104));
  const windowSlots = slots.slice(windowStart, windowStart + 104);
  const windowMax = Math.max(1, ...windowSlots.map((s) => s.hi - s.lo));

  const rows = histories ? buildChartRows(histories[kind], slot.week) : [];
  const shown = showAll ? rows : rows.slice(0, 20);
  const records = histories ? mostWeeksAtNumberOne(histories[kind], 5) : [];

  const jump = (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match) setWeek(weekIndexForTs(slots, new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime() / 1000));
  };

  return (
    <>
      <PageHeader
        title="Weekly charts"
        description={`Calendar weeks from Monday to Sunday in your local time. Each item's position is its rank among that week's scrobbles; "on the chart" means the top ${CHART_SIZE}.`}
      />

      <div className="panel mb-6 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" className="btn" disabled={slot.week <= 0} onClick={() => setWeek(slot.week - 1)} aria-label="Previous week">
              ←
            </button>
            <div className="min-w-[13rem] text-center">
              <p className="font-display text-lg font-bold">{formatWeekRange(slot.start, slot.end)}</p>
              <p className="text-xs text-muted">
                Week {formatNumber(slot.week + 1)} of {formatNumber(slots.length)}
              </p>
            </div>
            <button type="button" className="btn" disabled={slot.week >= slots.length - 1} onClick={() => setWeek(slot.week + 1)} aria-label="Next week">
              →
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-muted">
              Jump to
              <input type="date" className="input !w-auto !py-1.5" onChange={(e) => jump(e.target.value)} />
            </label>
            <button type="button" className="btn" onClick={() => setWeek(slots.length - 1)} disabled={slot.week === slots.length - 1}>
              Latest week
            </button>
          </div>
        </div>

        <div className="mt-4 flex h-16 items-end gap-[2px]" role="group" aria-label="Scrobbles per week, click a bar to open that week">
          {windowSlots.map((s) => {
            const count = s.hi - s.lo;
            const selected = s.week === slot.week;
            return (
              <button
                key={s.week}
                type="button"
                onClick={() => setWeek(s.week)}
                title={`${formatWeekRange(s.start, s.end)}: ${formatNumber(count)} scrobbles`}
                aria-label={`${formatWeekRange(s.start, s.end)}, ${count} scrobbles`}
                aria-current={selected ? "true" : undefined}
                className="group flex h-full min-w-0 flex-1 items-end"
              >
                <span
                  className={`block w-full rounded-t-[2px] ${selected ? "bg-ink" : "bg-cobalt/40 group-hover:bg-cobalt"}`}
                  style={{ height: `${Math.max(count === 0 ? 0 : 6, (count / windowMax) * 100)}%` }}
                />
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-xs text-muted">Showing up to two years around the selected week.</p>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatBlock
          label="Scrobbles"
          value={formatNumber(total)}
          detail={prevTotal === null ? "First week in the archive" : `${total - prevTotal >= 0 ? "+" : "−"}${formatNumber(Math.abs(total - prevTotal))} vs previous week`}
        />
        <StatBlock label="Unique tracks" value={histories ? formatNumber(histories.tracks.weeks[slot.week].unique) : "…"} />
        <StatBlock label="Unique artists" value={histories ? formatNumber(histories.artists.weeks[slot.week].unique) : "…"} />
        <StatBlock label="Unique albums" value={histories ? formatNumber(histories.albums.weeks[slot.week].unique) : "…"} />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Chart type" value={kind} onChange={(v) => { setKind(v); setShowAll(false); }} options={KIND_OPTIONS} />
        <p className="text-sm text-muted">NEW means not on last week&apos;s chart; RE means it charted earlier and came back.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          {!histories ? (
            <div className="panel space-y-3 p-4">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : total === 0 ? (
            <EmptyState title="No listening this week">Nothing was scrobbled between these dates. Use the arrows or the timeline to pick another week.</EmptyState>
          ) : (
            <>
              <ol className="panel divide-y divide-line">
                {shown.map((row) => {
                  const d = describe(index, kind, row.id);
                  return (
                    <li key={row.id} className="grid grid-cols-[2rem_2.75rem_2.75rem_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 sm:grid-cols-[2.25rem_3rem_2.75rem_minmax(0,1fr)_5rem_5rem_5rem_4rem] sm:px-4">
                      <span className={`text-right font-display text-lg font-bold ${row.rank === 1 ? "rounded-[3px] bg-lemon px-1 text-center" : ""}`}>{row.rank}</span>
                      <span className="text-center">
                        <MovementBadge row={row} />
                      </span>
                      <Artwork art={d.art} name={d.title} size={44} />
                      <div className="min-w-0">
                        <Link href={`${base}/history?${new URLSearchParams(kind === "artists" ? { artist: d.title } : kind === "tracks" ? { artist: d.artist, track: d.title } : { artist: d.artist, album: d.title })}`} className="block truncate font-medium hover:underline">
                          {d.title}
                        </Link>
                        {d.subtitle && <p className="truncate text-sm text-muted">{d.subtitle}</p>}
                        <p className="text-xs text-muted sm:hidden">
                          Last week {row.lastRank ?? "none"}, peak {row.peak}, {row.weeksOnChart} {row.weeksOnChart === 1 ? "week" : "weeks"}
                        </p>
                      </div>
                      <Stat label="Last week" value={row.lastRank ?? "–"} />
                      <Stat label="Peak" value={row.peak} />
                      <Stat label="Weeks" value={row.weeksOnChart} />
                      <div className="text-right">
                        <p className="font-semibold">{formatNumber(row.count)}</p>
                        <p className="text-xs text-muted">plays</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {rows.length > 20 && (
                <div className="pt-4 text-center">
                  <button type="button" className="btn" onClick={() => setShowAll((v) => !v)}>
                    {showAll ? "Show top 20" : `Show all ${rows.length} on this chart`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <aside className="panel h-fit p-4">
          <h2 className="section-title">Most weeks at number one</h2>
          <p className="mt-1 text-sm text-muted">Across your whole archive, for {KIND_OPTIONS.find((k) => k.id === kind)!.label.toLowerCase()}.</p>
          {!histories ? (
            <Skeleton className="mt-4 h-24 w-full" />
          ) : records.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Nothing yet.</p>
          ) : (
            <ol className="mt-4 space-y-3">
              {records.map((record) => {
                const d = describe(index, kind, record.id);
                return (
                  <li key={record.id} className="flex items-center gap-3">
                    <Artwork art={d.art} name={d.title} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{d.title}</p>
                      {d.subtitle && <p className="truncate text-xs text-muted">{d.subtitle}</p>}
                    </div>
                    <span className="text-sm font-semibold">{record.weeks} {record.weeks === 1 ? "week" : "weeks"}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </aside>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="hidden text-center sm:block">
      <p className="font-semibold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
