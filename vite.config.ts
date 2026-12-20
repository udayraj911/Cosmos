import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

const EXACT_HOST_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;

function isValidExactHostname(value: string): boolean {
  return Boolean(value) && value.length <= 253 && EXACT_HOST_RE.test(value);
}

function buildAllowedPreviewHosts(): string[] {
  const hosts = new Set<string>([
    'localhost',
    '127.0.0.1',
    'ais-dev-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app',
    'ais-pre-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app',
  ]);

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      const hostname = new URL(appUrl).hostname.toLowerCase();
      if (isValidExactHostname(hostname)) {
        hosts.add(hostname);
      }
    } catch {
      // Ignore malformed APP_URL values (e.g. template placeholders).
    }
  }

  const extraHosts = process.env.ALLOWED_PREVIEW_HOSTS?.split(',') ?? [];
  for (const raw of extraHosts) {
    const host = raw.trim().toLowerCase();
    // Reject wildcards (e.g. ".run.app" or "*.example.com") and malformed hostnames.
    if (isValidExactHostname(host)) {
      hosts.add(host);
    }
  }

  return Array.from(hosts);
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // Restrict Vite dev server strictly to exact trusted preview hostnames (no wildcards).
      allowedHosts: buildAllowedPreviewHosts(),
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
