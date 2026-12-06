import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
  moduleKey?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class WorkspaceErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: "",
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected UI error occurred.",
    };
  }

  public componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.moduleKey !== this.props.moduleKey) {
      this.setState({ hasError: false, errorMessage: "" });
    }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("WorkspaceErrorBoundary caught error:", error, errorInfo);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: "" });
    this.props.onReset?.();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto my-12 bg-white border border-slate-200 rounded-[6px] p-6 text-center">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-[6px] bg-rose-50 text-rose-700 border border-rose-200 mb-3">
            <AlertCircle size={20} />
          </div>
          <h2 className="text-[16px] font-semibold text-slate-900 m-0">
            Unable to render this workspace
          </h2>
          <p className="text-[12.5px] text-slate-600 mt-1.5 mb-4">
            {this.state.errorMessage}
          </p>
          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              style={{ borderRadius: "4px" }}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-[#0B6E75] hover:bg-[#09595F] text-white text-[12.5px] font-medium cursor-pointer"
            >
              <RotateCcw size={14} />
              <span>Retry module</span>
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.hash = "#/home";
                this.handleRetry();
              }}
              style={{ borderRadius: "4px" }}
              className="h-8 px-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-medium cursor-pointer"
            >
              Return to overview
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
