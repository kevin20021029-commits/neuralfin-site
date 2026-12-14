// User-agent heuristics for the campaign telemetry. Deliberately coarse: the
// console needs "which device / OS / browser" buckets, not a device model.
// Never used to fingerprint — no canvas, no fonts, no GPU probing.

export type DeviceKind = "mobile" | "tablet" | "desktop" | "bot" | "unknown";

export type UaInfo = {
  device: DeviceKind;
  os: string;
  browser: string;
  webview: string | null;
};

const WEBVIEWS: { re: RegExp; label: string }[] = [
  { re: /MicroMessenger/i, label: "wechat" },
  { re: /Instagram/i, label: "instagram" },
  { re: /FBAN|FBAV|FB_IAB/i, label: "facebook" },
  { re: /Line\//i, label: "line" },
  { re: /Weibo/i, label: "weibo" },
  { re: /\bQQ\/|QQBrowser/i, label: "qq" },
  { re: /musical_ly|BytedanceWebview|TikTok/i, label: "tiktok" },
  { re: /; wv\)/i, label: "android_wv" },
];

export function parseUa(raw: string | null | undefined): UaInfo {
  const ua = raw ?? "";
  if (!ua) return { device: "unknown", os: "unknown", browser: "unknown", webview: null };

  const webview = WEBVIEWS.find((w) => w.re.test(ua))?.label ?? null;

  let os = "other";
  if (/iPhone|iPad|iPod/.test(ua)) os = "ios";
  else if (/Android/i.test(ua)) os = "android";
  else if (/Windows/i.test(ua)) os = "windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macos";
  else if (/CrOS/i.test(ua)) os = "chromeos";
  else if (/Linux/i.test(ua)) os = "linux";

  let browser = "other";
  if (/Edg[A-Z]?\//.test(ua)) browser = "edge";
  else if (/OPR\/|Opera/.test(ua)) browser = "opera";
  else if (/SamsungBrowser/.test(ua)) browser = "samsung";
  else if (/MicroMessenger/.test(ua)) browser = "wechat";
  else if (/CriOS/.test(ua)) browser = "chrome";
  else if (/FxiOS|Firefox\//.test(ua)) browser = "firefox";
  else if (/Chrome\//.test(ua)) browser = "chrome";
  else if (/Safari\//.test(ua)) browser = "safari";

  let device: DeviceKind = "desktop";
  if (/bot|crawler|spider|headlesschrome|lighthouse|pingdom|curl\/|wget\//i.test(ua)) device = "bot";
  else if (/iPad|Tablet|PlayBook|Silk/.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) device = "tablet";
  else if (/Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua)) device = "mobile";

  return { device, os, browser, webview };
}
