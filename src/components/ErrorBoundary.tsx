import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected app error.' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ProDialer runtime error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#060B14] text-[#F1F5F9] flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-2xl bg-[#0C1424] border border-[#1E2E4A] p-6 space-y-4 text-center">
            <h1 className="text-lg font-bold">ProDialer encountered an issue</h1>
            <p className="text-xs text-[#94A3B8] break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-11 rounded-xl bg-[#2563EB] text-white text-sm font-semibold"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
