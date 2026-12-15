'use client';

import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class AdminErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Admin Dashboard Error:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed?.error) {
          friendly = `Database ${parsed.operationType || 'operation'} on ${parsed.path || 'record'} was blocked: ${parsed.error}`;
        }
      } catch {
        // Non-JSON error message
      }

      return (
        <div className="min-h-screen bg-[#fffcfd] px-4 py-16 flex items-center justify-center">
          <div className="w-full max-w-lg rounded-3xl border border-[#ead7df] bg-white p-8 shadow-[0_18px_50px_rgba(74,48,57,0.1)] text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#fff0f4] text-[#a23860]">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h2 className="display text-2xl text-[#4a3039]">Something went wrong</h2>
            <div className="mt-3 text-sm leading-relaxed text-[#775762] break-words">
              {friendly}
            </div>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#a23860] px-6 py-3 text-sm font-semibold text-white! hover:bg-[#862747] transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Try again</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
