export interface SummaryItem {
  key: string;
  total: number;
}

export function topItems<T>(items: T[], n: number): T[] {
  return items.slice(0, Math.max(0, n));
}

export interface TimelineDay {
  date: string;
  projects: { name: string; duration: number }[];
}

export function timelineSeries(timeline: TimelineDay[]): { labels: string[]; series: { name: string; data: number[] }[] } {
  const labels = timeline.map((day) => day.date);
  const names = Array.from(new Set(timeline.flatMap((day) => day.projects.map((p) => p.name)))).sort();
  const series = names.map((name) => ({
    name,
    data: timeline.map((day) => day.projects.filter((p) => p.name === name).reduce((acc, p) => acc + p.duration, 0)),
  }));
  return { labels, series };
}

export interface HourlyProject {
  project: string;
  items: { from_time: string; duration: number; entity: string }[];
}

export interface HourlySegment {
  project: string;
  entity: string;
  start: number;
  end: number;
  duration: number;
}

export function hourlySegments(hourly: HourlyProject[]): HourlySegment[] {
  const segments: HourlySegment[] = [];
  for (const group of hourly) {
    for (const item of group.items) {
      const start = Date.parse(item.from_time);
      if (!Number.isFinite(start)) continue;
      const durationMs = Math.max(0, item.duration / 1e6);
      segments.push({ project: group.project, entity: item.entity, start, end: start + durationMs, duration: durationMs });
    }
  }
  return segments;
}
