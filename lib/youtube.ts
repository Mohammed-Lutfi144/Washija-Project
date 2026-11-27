const ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * يستخرج معرّف فيديو يوتيوب من الصيغ المدعومة:
 * youtube.com/watch?v=ID · youtu.be/ID · youtube.com/shorts/ID (مع أو بدون www/m).
 * يعيد null لأي رابط آخر.
 */
export function extractYouTubeId(input: string | null | undefined): string | null {
  if (!input) return null;
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  const host = url.hostname.replace(/^(www\.|m\.)/, "");
  let id: string | null = null;

  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (url.pathname.startsWith("/shorts/")) id = url.pathname.split("/")[2] ?? null;
  }

  return id && ID_RE.test(id) ? id : null;
}

export const youTubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}`;
export const youTubeThumbUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
