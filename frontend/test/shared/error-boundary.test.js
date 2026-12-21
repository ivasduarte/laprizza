import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import ErrorBoundary from '../../src/shared/ui/feedback/error-boundary.js';

/** Boundary instance whose setState applies synchronously. */
const boundary = (props) => {
  const instance = new ErrorBoundary(props);
  instance.props = props;
  instance.setState = (change) => {
    instance.state = { ...instance.state, ...change };
  };
  return instance;
};

describe('error boundary', () => {
  const fallback = (error, reset) => ({ fallback: error.message, reset });

  it('renders its children while there is no error', () => {
    const instance = boundary({ children: 'scene', fallback, resetKey: 1 });
    assert.equal(instance.render(), 'scene');
  });

  it('shows the fallback with the error and a reset action', () => {
    const instance = boundary({ children: 'scene', fallback, resetKey: 1 });
    instance.state = ErrorBoundary.getDerivedStateFromError(new Error('boom'));
    const shown = instance.render();
    assert.equal(shown.fallback, 'boom');
    shown.reset();
    assert.equal(instance.render(), 'scene');
  });

  it('clears the error when the reset key changes', () => {
    const instance = boundary({ children: 'scene', fallback, resetKey: 1 });
    instance.state = { error: new Error('boom') };
    instance.props = { ...instance.props, resetKey: 2 };
    instance.componentDidUpdate({ resetKey: 1 });
    assert.equal(instance.state.error, null);
  });
});
