// lib/maps.ts
import { Alert, Platform } from "react-native";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

/** Normalize possibly messy strings into safe https URLs (or a Google search). */
function normalizeHttpUrl(raw: unknown): { url: string; original: string; parsed: URL | null } | null {
  if (!raw) return null;
  let s = String(raw).trim();

  // Fix curly quotes that sometimes appear from copy/paste
  s = s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");

  // If looks like a bare domain/path, add scheme
  const looksLikeDomain =
    /^((www\.)?[-a-z0-9@:%._+~#=]{2,256}\.[a-z]{2,63}\b)(\/.*)?$/i.test(s) &&
    !/^[a-z]+:\/\//i.test(s);

  if (looksLikeDomain) s = `https://${s}`;

  // Common Maps domains w/o scheme
  if (/^(maps\.app\.goo\.gl|goo\.gl\/maps|google\.com\/maps|www\.google\.com\/maps)/i.test(s) && !/^https?:\/\//i.test(s)) {
    s = `https://${s}`;
  }

  // Try parse as URL (as-is, then encoded)
  const tryParse = (v: string) => {
    try { return new URL(v); } catch { return null; }
  };

  let parsed = tryParse(s);
  if (!parsed) parsed = tryParse(encodeURI(s));

  if (parsed) return { url: parsed.toString(), original: s, parsed };

  // Last resort: Google search
  const q = encodeURIComponent(String(raw).trim());
  const url = `https://www.google.com/search?q=${q}`;
  return { url, original: s, parsed: tryParse(url) };
}

/** Decide if we should prefer opening in a browser tab instead of deep-linking into the Maps app. */
function shouldPreferBrowser(u: URL): boolean {
  const host = u.hostname.toLowerCase();
  const path = u.pathname;
  const isGoogle = host === "google.com" || host === "www.google.com";
  const isShare = host === "maps.app.goo.gl" || (host === "goo.gl" && path.startsWith("/maps"));

  // Exact place deep links tend to be under /maps/place/; these are most prone to app re-interpretation.
  const looksLikePlace =
    path.includes("/maps/place/") ||
    u.searchParams.has("query_place_id") ||
    (u.searchParams.get("query") || "").startsWith("place_id:");

  // Prefer browser for official place/share links so we preserve the exact URL first.
  return (isGoogle && looksLikePlace) || isShare;
}

/**
 * Robust external opener that:
 *  - Normalizes/repairs the URL
 *  - Opens Google "place" and share links in an in-app browser (most accurate)
 *  - Otherwise tries Linking.openURL, with a browser fallback
 */
export async function openExternalUrl(raw: unknown): Promise<void> {
  const normalized = normalizeHttpUrl(raw);
  if (!normalized) {
    Alert.alert("Invalid link", "No URL provided.");
    return;
  }

  const { url, original, parsed } = normalized;

  // 1) Prefer browser for Google place/share links to avoid misrouting in the Maps app
  if (parsed && shouldPreferBrowser(parsed)) {
    try {
      await WebBrowser.openBrowserAsync(url, {
        enableBarCollapsing: true,
        showTitle: true,
        // (Optional) you can set toolbarColor on Android here if desired
      });
      return;
    } catch {
      // If browser fails, fall through to Linking as a backup
    }
  }

  // 2) Normal path: try system handler (opens app or browser)
  try {
    const can = await Linking.canOpenURL(url);
    if (can) {
      await Linking.openURL(url);
      return;
    }
  } catch {
    // ignore and try browser fallback
  }

  // 3) Fallback: open in in-app browser
  try {
    await WebBrowser.openBrowserAsync(url, {
      enableBarCollapsing: true,
      showTitle: true,
    });
  } catch {
    Alert.alert(
      "Could not open link",
      `Please copy and open this URL in your browser:\n\n${url}\n\n(From: ${original})`
    );
  }
}

// Add or replace this in lib/maps.ts
export function buildMapsNameSearchUrl(name: string, locality?: string, address?: string): string {
  // Clean up the name for better search results
  const cleanName = String(name)
    .replace(/\([^)]*\)/g, " ")   // remove (...) fragments
    .replace(/[\/|]/g, " ")       // slashes/pipes → spaces
    .replace(/\s+/g, " ")
    .trim();

  // If a locality is provided, explicitly search "NAME in LOCALITY"
  // e.g., "Chaya in Baguio"
  const city =
    locality ||
    (/Baguio/i.test(String(address || "")) ? "Baguio" : "");

  const query = city ? `${cleanName} in ${city}` : cleanName;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
