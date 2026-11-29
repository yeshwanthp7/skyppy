import { Component } from 'react';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-ivory flex items-center justify-center p-4">
          <Card className="max-w-md w-full space-y-4 text-center">
            <h1 className="text-xl font-bold text-forest">Something went wrong</h1>
            <p className="text-sm text-ink/75">{this.state.message}</p>
            <Button onClick={() => window.location.assign('/')}>Return to Storefront</Button>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
