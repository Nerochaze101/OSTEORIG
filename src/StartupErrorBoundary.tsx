import React, {Component, type ErrorInfo, type ReactNode} from 'react';

type Props = {children: ReactNode};
type State = {error: Error | null};

export class StartupErrorBoundary extends Component<Props, State> {
  state: State = {error: null};

  static getDerivedStateFromError(error: Error): State {
    return {error};
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('OSTEORIG startup/render failure:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{minHeight: '100vh', padding: '24px', background: '#07090e', color: '#f1f5f9', fontFamily: 'system-ui, sans-serif'}}>
          <h1 style={{fontSize: '22px', fontWeight: 700, marginBottom: '12px'}}>OSTEORIG could not start</h1>
          <p style={{color: '#cbd5e1', marginBottom: '12px'}}>A startup or rendering error stopped the interface. Send this message so the issue can be fixed:</p>
          <pre style={{whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', padding: '14px', borderRadius: '8px', background: '#111827', color: '#fca5a5'}}>{this.state.error.message || String(this.state.error)}</pre>
          <button onClick={() => window.location.reload()} style={{marginTop: '16px', padding: '10px 14px', borderRadius: '6px', background: '#0891b2', color: 'white'}}>Reload app</button>
        </main>
      );
    }
    return this.props.children;
  }
}
