/* If a screen crashes, show a friendly message instead of a white page.
   (React needs a class component for this.) */
import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";

type Props = { children: ReactNode };
type State = { failed: boolean };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Screen error:", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const ar = document.documentElement.lang === "ar";
    return (
      <main className="screen center pad-x" role="alert">
        <div className="icon-circle">!</div>
        <h1>{ar ? "حدث خطأ غير متوقع" : "Something went wrong"}</h1>
        <p className="sub">
          {ar ? "لم يتم تحويل أي أموال. أعد تحميل الصفحة للمتابعة." : "No money was moved. Reload the page to continue."}
        </p>
        <button type="button" className="btn" onClick={() => window.location.assign("/")}>
          {ar ? "إعادة التحميل" : "Reload"}
        </button>
      </main>
    );
  }
}
