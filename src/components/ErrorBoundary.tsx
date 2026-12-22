import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  isPermissionError: boolean;
}

function isEnglishMode(): boolean {
  try {
    return localStorage.getItem('11xbdts_lang_v2') !== 'bn';
  } catch {
    return true;
  }
}

function detectPermissionError(error: Error): boolean {
  const msg = error?.message || '';
  if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
    return true;
  }
  try {
    const parsed = JSON.parse(msg);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.error === 'string' &&
      parsed.error.toLowerCase().includes('permission')
    ) {
      return true;
    }
  } catch {
    // Plain runtime error message
  }
  return false;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    isPermissionError: false,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      isPermissionError: detectPermissionError(error),
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught app error:', error.message, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    try {
      window.location.href = '/';
    } catch {
      window.location.reload();
    }
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isEn = isEnglishMode();

    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/25 bg-[#0f172a] p-6 shadow-2xl text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-2xl font-bold">
            !
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-white">
              {isEn ? 'Something went wrong' : 'সাময়িক একটি সমস্যা হয়েছে'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {this.state.isPermissionError
                ? isEn
                  ? 'We could not access this data right now. Please refresh or sign in again.'
                  : 'এই মুহূর্তে ডাটা লোড করা যায়নি। অনুগ্রহ করে পেজটি রিলোড করুন অথবা পুনরায় লগইন করুন।'
                : isEn
                  ? 'An unexpected error interrupted this screen. Reloading usually fixes it right away.'
                  : 'অপ্রত্যাশিত একটি সমস্যার কারণে এই পেজটি দেখানো যাচ্ছে না। রিলোড করলে সাধারণত সাথে সাথে ঠিক হয়ে যায়।'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
            >
              {isEn ? 'Reload Page' : 'পেজ রিলোড করুন'}
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="flex-1 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {isEn ? 'Go Home' : 'হোমে ফিরে যান'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
