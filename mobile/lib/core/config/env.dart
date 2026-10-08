// Backend location. The web app reaches the backend through the /api-backend
// proxy (Vite in dev, Apache in prod); the app needs the full URL instead.
//
// Override per build:
//   flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5003
// (10.0.2.2 is the host machine as seen from the Android emulator.)
class Env {
  static const apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://flintbox.io/api-backend',
  );

  // Socket.IO is served from the site root, the same as the web's io().
  static const socketUrl = String.fromEnvironment(
    'SOCKET_URL',
    defaultValue: 'https://flintbox.io',
  );
}
