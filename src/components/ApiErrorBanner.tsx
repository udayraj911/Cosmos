import React, { useEffect, useState } from 'react';
import { AlertCircle, Clock, RefreshCw } from 'lucide-react';
import type { ScopedApiError } from '../lib/apiClient';

export function useScopedErrorState() {
  const [error, setError] = useState<ScopedApiError | null>(null);
  return { error, setError };
}

interface ApiErrorBannerProps {
  error: ScopedApiError;
  onRetry?: () => void;
  retrying?: boolean;
  title?: string;
}

export const ApiErrorBanner: React.FC<ApiErrorBannerProps> = ({
  error,
  onRetry,
  retrying = false,
  title,
}) => {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(error.retryAfterSeconds ?? 0);

  useEffect(() => {
    setRemainingSeconds(error.retryAfterSeconds ?? 0);
  }, [error]);

  useEffect(() => {
    if (remainingSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [remainingSeconds]);

  const isRateLimit = error.status === 429 || error.code.includes('RATE_LIMIT') || error.code === 'GEMINI_QUOTA_EXHAUSTED';
  const heading =
    title ??
    (isRateLimit
      ? 'Rate limit active'
      : error.status === 401
        ? 'Sign-in required'
        : error.status === 504
          ? 'Request timed out'
          : error.status === 0
            ? 'Network interrupted'
            : 'Data unavailable');

  const canRetry = Boolean(onRetry) && !retrying && remainingSeconds <= 0;

  return (
    <div
      role="alert"
      className={`rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
        isRateLimit
          ? 'border-[#e8b84b]/40 bg-[#e8b84b]/10'
          : 'border-[#ff4433]/35 bg-[#ff4433]/10'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0">
        {isRateLimit ? (
          <Clock className="w-5 h-5 text-[#e8b84b] shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-5 h-5 text-[#ff6655] shrink-0 mt-0.5" />
        )}
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#f0ead8]">{heading}</p>
          <p className="text-xs text-slate-300 mt-1 break-words">{error.message}</p>
          {remainingSeconds > 0 && (
            <p className="text-[11px] font-mono text-[#e8b84b] mt-1.5 tabular-nums">
              Retry available in {remainingSeconds}s
            </p>
          )}
        </div>
      </div>

      {onRetry && (
        <button
          type="button"
          disabled={!canRetry}
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-[#f0ead8] shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
          {remainingSeconds > 0 ? `Wait ${remainingSeconds}s` : 'Retry'}
        </button>
      )}
    </div>
  );
};

export default ApiErrorBanner;
