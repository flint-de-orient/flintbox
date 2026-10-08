# FlintBox mobile

Flutter app (Android + iOS) for the FlintBox backend in `../backend`.

## Run

```sh
flutter pub get
flutter run                                              # talks to https://flintbox.io/api-backend
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5003 --dart-define=SOCKET_URL=http://10.0.2.2:5003
```

`10.0.2.2` is the host machine as seen from the Android emulator.

## Release build (Play Store)

```sh
flutter build appbundle --release      # build/app/outputs/bundle/release/app-release.aab
```

Signing uses `android/key.properties` and `android/app/upload-keystore.jks`.
Both are gitignored. **Back both up somewhere safe** (password manager or
company drive). Play only accepts updates signed with the same upload key.
Without `key.properties` the release build falls back to the debug key, and
Play will reject that build.

Bump `version:` in `pubspec.yaml` (the `+N` build number) for every upload.

## Push notifications

The backend sends a push for every customer message (WhatsApp, Facebook,
Instagram, email) and for a call-back reminder shortly before it falls due.
Pushes go to every admin of the tenant and to the employee the contact is
assigned to. Tapping one opens that conversation.

Push stays off, and everything else keeps working, until Firebase is set up:

1. Create a project at <https://console.firebase.google.com>.
2. **Android:** add an Android app with package `in.flintdeorient.flintbox`,
   download `google-services.json` and put it in `android/app/`.
3. **iOS** (needs a Mac): add an iOS app with bundle id `in.flintdeorient.flintbox`,
   add `GoogleService-Info.plist` to the Runner target in Xcode, turn on the
   *Push Notifications* capability, and upload an APNs key under
   Firebase → Project settings → Cloud Messaging.
4. **Backend:** Firebase → Project settings → Service accounts → *Generate new
   private key*. Put the JSON on the server (never in git) and set
   `FIREBASE_SERVICE_ACCOUNT_PATH` in `backend/.env`. When this is set up
   correctly, the startup log says `Push: Firebase Cloud Messaging on`.

Known gap: n8n can write into `wp_messages` directly, without going through
`POST /wp/messages`. Messages saved that way don't trigger a push.
