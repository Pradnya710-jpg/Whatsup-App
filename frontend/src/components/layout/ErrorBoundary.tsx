import { Component, type ReactNode } from 'react';

interface Props { children: ReactNode }
interface State { error: Error | null }

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  handleReset = () => {
    localStorage.clear();
    window.location.href = '/login';
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="min-h-screen bg-[#f0f2f5] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-lg p-8 max-w-sm w-full text-center">
          <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-red-500 text-xl">!</span>
          </div>
          <h2 className="text-base font-semibold text-[#111b21] mb-2">Something went wrong</h2>
          <p className="text-xs text-[#667781] mb-1 font-mono bg-[#f0f2f5] rounded px-3 py-2 text-left break-all">
            {error.message}
          </p>
          <p className="text-xs text-[#667781] mt-3 mb-5">
            This is usually caused by stale session data. Clearing it will fix the issue.
          </p>
          <button
            onClick={this.handleReset}
            className="w-full py-2.5 bg-[#25d366] hover:bg-[#20bc5a] text-white text-sm font-medium rounded-lg transition-colors"
          >
            Clear data &amp; go to login
          </button>
        </div>
      </div>
    );
  }
}
