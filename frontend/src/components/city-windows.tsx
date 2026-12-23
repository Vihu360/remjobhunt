"use client";

import { formatHour, localHour, useNow } from "@/lib/time";
import { Moon, Sun } from "lucide-react";
import type { CityId } from "./city-view";
import styles from "./city-windows.module.css";

// `still` is the hour drawn before the browser knows the real time.
const CITIES: { id: CityId; name: string; zone: string; still: number }[] = [
  { id: "mexico-city", name: "Mexico City", zone: "America/Mexico_City", still: 6 },
  { id: "lisbon", name: "Lisbon", zone: "Europe/Lisbon", still: 12 },
  { id: "nairobi", name: "Nairobi", zone: "Africa/Nairobi", still: 15 },
  { id: "bengaluru", name: "Bengaluru", zone: "Asia/Kolkata", still: 17.5 },
  { id: "tokyo", name: "Tokyo", zone: "Asia/Tokyo", still: 21 },
];

/** Five cities seen through windows, each lit by its real local time. */
export function CityWindows() {
  const now = useNow();

  return (
    <ul className={styles.row} aria-label="Local time in five cities">
      {CITIES.map((city) => {
        const hour = now === null ? null : localHour(city.zone, now);
        const ClockIcon = (hour ?? city.still) >= 6 && (hour ?? city.still) < 18 ? Sun : Moon;
        return (
          <li key={city.id} data-city={city.id} className={styles.window}>
            <ClockIcon size={15} aria-hidden />
            <span className={styles.label}>
              <strong>{city.name}</strong>
              <span className={styles.time}>{hour === null ? " " : formatHour(hour)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
