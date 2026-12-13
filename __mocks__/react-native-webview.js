// Jest stand-in for react-native-webview (the phone maps, components/shared/OsmMap). The real
// module is a TurboModule whose require throws outside a built app, and any screen holding a map
// imports it (Home through the place picker). Nothing in a test can run the map page, so the
// WebView renders as a plain view that keeps its props; the page itself is tested on its own
// (__tests__/osmMapPage.test.ts). A root __mocks__ file replaces a node module for every test
// without a jest.mock call, which NativeWind's JSX transform would break inside a mock factory.
const React = require('react');
const { View } = require('react-native');

const WebView = React.forwardRef(function WebView(props, ref) {
  React.useImperativeHandle(ref, () => ({ injectJavaScript: () => undefined }));
  return React.createElement(View, { testID: 'webview', ...props });
});

module.exports = { __esModule: true, WebView, default: WebView };
