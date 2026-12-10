const OPGG_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const DEFAULT_REGION = "lan";

/**
 * Construye la URL de perfil de OP.GG para un Riot ID (nickname + #tag) en LAN.
 * Devuelve null si falta nickname o riotTag.
 */
export function buildOpggSummonerUrl(
  nickname: string,
  riotTag: string,
  region = DEFAULT_REGION
): string | null {
  const cleanNick = nickname.trim();
  const cleanTag = riotTag.replace(/^#+/, "").trim();
  if (!cleanNick || !cleanTag) {
    return null;
  }
  return `https://op.gg/lol/summoners/${encodeURIComponent(region)}/${encodeURIComponent(cleanNick)}-${encodeURIComponent(cleanTag)}`;
}

/**
 * Verifica si el perfil realmente existe y coincide en OP.GG (LAN).
 * Si existe (HTTP 200 y página válida de Summoner stats), devuelve la URL exacta;
 * si no existe o no coincide (404 / sin perfil), devuelve null para no enlazarlo.
 */
export async function verifyOpggProfile(
  nickname: string,
  riotTag: string,
  region = DEFAULT_REGION
): Promise<string | null> {
  const url = buildOpggSummonerUrl(nickname, riotTag, region);
  if (!url) {
    return null;
  }

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": OPGG_USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(7000),
    });

    if (response.status !== 200) {
      return null;
    }

    const html = await response.text();
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const title = titleMatch?.[1] ?? "";

    // OP.GG devuelve "<Nickname>#<Tag> - Summoner stats - League of Legends" para perfiles válidos
    if (/Summoner stats/i.test(title)) {
      return url;
    }

    return null;
  } catch {
    return null;
  }
}
