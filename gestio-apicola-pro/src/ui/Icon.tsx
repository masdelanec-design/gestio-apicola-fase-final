const PATHS = {
  dashboard: 'M4 4h16v4H4zM4 11h7v9H4zM14 11h6v9h-6z',
  apiary: 'M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 1 1 13 0C18.5 15.4 12 21 12 21zM12 8.2a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z',
  hive: 'M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z',
  inspections: 'M9 4h6v3H9zM7 5.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1h-1M9 14l2 2 4-4.5',
  queens: 'M4 17l-1-9 5 4 4-7 4 7 5-4-1 9zM5 20.5h14',
  treatments: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM12 9v6M9 12h6',
  feeding: 'M12 3s6 6.2 6 10.5a6 6 0 0 1-12 0C6 9.2 12 3 12 3z',
  breeding: 'M12 21v-8m0 0L6 6m6 7l6-7M6 6V3m0 3H3m15 0V3m0 3h3',
  incidents: 'M12 4l9 16H3zM12 10v4M12 17.2v.1',
  harvests: 'M8 3h8v3H8zM6 6h12v2c1 1 1 2 1 3v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-8c0-1 0-2 1-3z',
  workers: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6',
  exchange: 'M4 8h14l-3-3M20 16H6l3 3',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  reports: 'M5 20V10M12 20V4M19 20v-7M3 20h18',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6',
  more: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  photo: 'M4 7h3l1.5-2h7L17 7h3v12H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
