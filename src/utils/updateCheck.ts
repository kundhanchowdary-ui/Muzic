export const CURRENT_APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
export const APK_DOWNLOAD_URL = 'https://github.com/kundhanchowdary-ui/Muzic/releases/latest/download/Muzic-universal.apk';
const LATEST_RELEASE_API = 'https://api.github.com/repos/kundhanchowdary-ui/Muzic/releases/latest';

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  downloadUrl: string;
  releaseUrl: string;
}

function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const res = await fetch(LATEST_RELEASE_API, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`Update check returned HTTP ${res.status}`);
  const data = (await res.json()) as {
    tag_name?: string;
    html_url?: string;
    assets?: { name?: string; browser_download_url?: string }[];
  };
  const latestVersion = (data.tag_name || CURRENT_APP_VERSION).replace(/^v/i, '');
  const apkAsset = data.assets?.find((a) => a.name === 'Muzic-universal.apk') ?? data.assets?.find((a) => a.name?.endsWith('.apk'));
  return {
    hasUpdate: compareVersions(latestVersion, CURRENT_APP_VERSION) > 0,
    currentVersion: CURRENT_APP_VERSION,
    latestVersion,
    downloadUrl: apkAsset?.browser_download_url || APK_DOWNLOAD_URL,
    releaseUrl: data.html_url || 'https://github.com/kundhanchowdary-ui/Muzic/releases/latest',
  };
}
