import React from 'react';

export default class ScreenBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    // Never log: the error may contain a transcript or field values.
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="screen-error" role="alert">
          <p>{this.props.message}</p>
          <button type="button" className="primary" onClick={this.props.onReset}>
            {this.props.resetLabel}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
