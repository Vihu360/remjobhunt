import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";

const API = process.env.API_URL ?? "http://localhost:4000";
const SESSION = "remotejobs_session";

/**
 * A request from the server to the jobs API, as the person viewing the page: their session goes along,
 * so the API can tell whether to include what's premium. Call it inside <Suspense>: it reads a cookie.
 */
export async function apiFetch(path: string) {
  const session = (await cookies()).get(SESSION)?.value;
  return fetch(new URL(path, API), {
    signal: AbortSignal.timeout(8000),
    ...(session && { headers: { cookie: `${SESSION}=${session}` } }),
  });
}

/** An answer from the API, or null, logged, when there isn't one. */
export async function getJson<T>(path: string): Promise<T | null> {
  try {
    const response = await apiFetch(path);
    if (!response.ok) throw new Error(`${path} answered ${response.status}`);
    return await response.json();
  } catch (error) {
    // Next ends a request this way when it stops rendering a page ahead of time: not a failure.
    unstable_rethrow(error);
    console.error("Could not load from the jobs API:", error);
    return null;
  }
}
