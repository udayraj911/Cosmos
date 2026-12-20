import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: string;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : 'An unexpected display error occurred.';
    return {
      hasError: true,
      message: raw.slice(0, 220),
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error(`[COSMOS ErrorBoundary:${this.props.scope ?? 'app'}]`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && this.props.resetKey !== prevProps.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="relative z-10 w-full max-w-2xl mx-auto px-4 py-16">
        <div className="rounded-2xl border border-[#ff4433]/35 bg-[#050b1d]/92 backdrop-blur-xl p-6 sm:p-8 space-y-4 text-left shadow-2xl">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#ff6655] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-[#f0ead8]">
                This section encountered an issue
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Other sections of COSMOS remain available. You can retry loading this view or switch
                using the navigation bar above.
              </p>
              {this.state.message && (
                <p className="text-xs font-mono text-slate-400 pt-1 break-words">
                  {this.state.message}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-medium text-[#f0ead8] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry section
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
