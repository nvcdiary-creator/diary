import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'अप्रत्याशित प्रणाली त्रुटि देखियो।',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let readableError = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          readableError = `${parsed.error} (${parsed.operationType || ''} · ${parsed.path || ''})`;
        }
      } catch {
        // Plain error message
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <h2 className="text-base font-semibold text-slate-900">
                  प्रणालीमा प्राविधिक अवरोध उत्पन्न भयो
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  डाटा लोड वा सुरक्षित गर्ने क्रममा समस्या देखियो। कृपया पुनः प्रयास गर्नुहोस् वा प्रणाली प्रशासकलाई सम्पर्क गर्नुहोस्।
                </p>
                <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs font-mono text-slate-700 break-words">
                  {readableError}
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={this.handleReset}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#007ACC] hover:bg-[#0063A5] rounded-md transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    पृष्ठ पुनः लोड गर्नुहोस्
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
