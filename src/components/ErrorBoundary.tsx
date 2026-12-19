import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-[#F4F1EA] text-[#111111] px-6 py-16">
          <div className="max-w-md w-full border border-[#DDD7CB] bg-[#F4F1EA] p-8 text-center">
            <p className="text-xs tracking-wider text-[#777777] mb-3">AVEZQARIO</p>
            <h1 className="text-2xl font-semibold tracking-tight mb-3">Something went wrong</h1>
            <p className="text-sm text-[#555555] mb-6 leading-relaxed">
              We hit an unexpected issue while rendering this page. Reload to continue browsing.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-3 bg-[#111111] text-[#F4F1EA] text-sm font-medium hover:bg-[#2a2a2a] transition-colors"
            >
              Reload Page
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
