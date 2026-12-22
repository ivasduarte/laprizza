import { Component } from 'react';

/**
 * Keeps a rendering error inside one part of the page: the rest of the SPA
 * stays usable and `fallback(error, reset)` is shown in its place. A change
 * in `resetKey` (e.g. another configuration) clears the error.
 */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Rendering error caught by ErrorBoundary', error, info);
  }

  componentDidUpdate(previous) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.reset();
    }
  }

  reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (error) return this.props.fallback(error, this.reset);
    return this.props.children;
  }
}
