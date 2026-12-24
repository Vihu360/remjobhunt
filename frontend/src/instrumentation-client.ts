import { startAnalytics } from "@/lib/analytics";

// Runs once, before the page becomes interactive. Analytics failing must never stop the site.
try {
  startAnalytics();
} catch (error) {
  console.error("Analytics didn’t start:", error);
}
