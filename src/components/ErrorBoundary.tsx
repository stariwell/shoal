import React from 'react';
import { logClient } from '../utils/logger';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected workspace rendering error.' };
  }

  componentDidCatch(error: Error): void {
    logClient('ERROR', 'ErrorBoundary', error?.stack || error?.message || 'Unknown error', true);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen flex items-center justify-center bg-[#1e1e1e] text-[#e6e6e6] p-6">
          <div className="max-w-md w-full bg-[#2b2b2b] border border-[#3d3d3d] rounded-lg p-6 space-y-4">
            <h1 className="text-lg font-semibold">Workspace Recovery</h1>
            <p className="text-sm text-[#a6a6a6]">
              An unexpected error interrupted rendering. Your offline drafts remain preserved locally.
            </p>
            <p className="text-xs font-mono-num text-[#f87171] bg-[#1c1c1c] p-3 rounded border border-[#3d3d3d] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-medium bg-[#1473e6] hover:bg-[#2680eb] text-white rounded transition-colors"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
