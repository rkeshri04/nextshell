# Test on an iPhone with a free Apple ID

You don't need the paid Apple Developer Program to run your own app on your own iPhone. You need it for
the App Store, TestFlight and push notifications.

## What a free Apple ID limits

- **The app stops opening after 7 days.** Run the install command again to get another 7 days. The app's
  data stays, as long as you don't delete the app first.
- You can have 3 of these apps on an iPhone at once.
- You can register 10 app IDs in 7 days, so don't change the bundle ID for every try.

Apple's [membership comparison](https://developer.apple.com/support/compare-memberships/) has the current
numbers.

## Once for each Mac

1. In Xcode, open **Settings → Accounts** and add your Apple ID. A "Personal Team" appears.
2. Select the team, choose **Manage Certificates**, and add an **Apple Development** certificate if there
   is none.

## Once for each iPhone

1. Connect the iPhone to the Mac with a cable, unlock it, and tap **Trust**.
2. Open **Window → Devices and Simulators** in Xcode and wait until the iPhone is ready.
3. On the iPhone, turn on **Settings → Privacy & Security → Developer Mode**. The iPhone restarts. The
   setting only shows up after the iPhone has been connected to Xcode.

## Install the app

Choose a bundle ID that nobody else uses, such as `com.yourname.nextshell`. Apple ties it to your team, so
the demo's own `dev.nextshell.demo` won't work for you. For the demo:

```sh
APP_BUNDLE_ID=com.yourname.nextshell pnpm ios --device
```

For your own app, set the ID in `app.config.ts` and use the command from
[the guide](existing-app.md#4-run-it-on-your-iphone).

Keep the phone unlocked. The first time, iOS may refuse to open the app. Then go to **Settings → General →
VPN & Device Management**, tap your Apple ID and choose **Trust**, and open the app from the home screen.

These are Release builds. Development builds are slower, so don't judge the app's speed by them.

## Test over HTTPS

Browsers only offer some features to pages from a secure address. At `http://192.168.1.20:3000` these are
missing or fail:

- the microphone and camera (`navigator.mediaDevices`)
- speech recognition
- `crypto.randomUUID()` and `crypto.subtle`
- Web Locks (`navigator.locks`)
- copying with `navigator.clipboard`

`http://localhost:3000` counts as secure, so all of it works on the Mac and only breaks on the phone. If
`crypto.randomUUID()` is the only one you need, `crypto.getRandomValues()` works everywhere.

### 1. Give the site an HTTPS address

Build and start the site as usual. Then choose one of these, in a second terminal.

**Tailscale** keeps the site private and its address stays the same, so you build the app once. Install
[Tailscale](https://tailscale.com/download) on the Mac and the iPhone, and sign in to the same account on
both. Then:

```sh
tailscale serve 3000
```

The first time, it may ask you to turn on HTTPS for your network. It prints an address like
`https://your-mac.your-network.ts.net`. Keep Tailscale connected on the iPhone.

**A Cloudflare quick tunnel** needs no account and nothing on the iPhone:

```sh
brew install cloudflared
cloudflared tunnel --url http://localhost:3000
```

It prints an address like `https://some-random-words.trycloudflare.com`.

- **Anyone with the address can open your site** while the command runs. Don't use it with real data.
- The address changes every time, and the app has to be built again with the new one.
- Server-sent events don't work through it, which some chat and AI features use.
- Leave out `--allowed-mail`. Its sign-in page is on another site, so the app would open it in Safari.

Both are slower than the local network, so don't judge the app's speed by them.

### 2. Build the app with that address

In your app's folder:

```sh
export EXPO_PUBLIC_WEB_URL=https://your-mac.your-network.ts.net
npx expo prebuild --clean --platform ios
npx expo run:ios --configuration Release --device
```

`prebuild` is needed when you switch between `http://` and `https://`. It clears changes you made in Xcode.
The address stays set until you close the terminal or run `unset EXPO_PUBLIC_WEB_URL`. For the demo, use the
same commands in `apps/demo-native`, and set `APP_BUNDLE_ID` to your own ID in the same way first.

If your site checks where requests or sign-ins come from, such as with a list of allowed redirect addresses,
add the new address there.

### 3. Ask for the microphone or camera

HTTPS isn't enough for these. The app has to say why it needs them, or iOS refuses without asking. Add the
ones you use to `infoPlist` in `app.config.ts`, for the public address too:

```ts
infoPlist: {
  NSMicrophoneUsageDescription: "Records your voice messages.",
  NSSpeechRecognitionUsageDescription: "Turns your speech into text.", // Also needs the microphone.
  NSCameraUsageDescription: "Takes photos of your receipts.",
  ...(isLocalHttp && {
    NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
    NSLocalNetworkUsageDescription: "Loads the site from your computer.",
  }),
},
```

Then run the commands from step 2 again. Every page has its own webview, so iOS can ask again on another
page.

## Problems and fixes

**The microphone, speech recognition or `crypto.randomUUID()` works on the Mac but not on the iPhone.**
[Test over HTTPS](#test-over-https).

**"No code signing certificates are available to use."** Follow [Once for each Mac](#once-for-each-mac).

**Xcode can't register the bundle ID, or says it isn't available.** Someone else has it. Choose another
one. If you had already built the app, first delete the `ios` folder, which is generated
(`apps/demo-native/ios` for the demo).

**"Signing for … requires a development team."** Open the `.xcworkspace` in the `ios` folder in Xcode,
select the app under **Targets**, and choose your team under **Signing & Capabilities**. Then run the
command again.

**"… doesn't match the entitlements file's value"**, in an app with the Dynamic Island plugin. Set up both parts of the
app for [signing](live-activity.md#sign-it), also after each `prebuild --clean`.

**The build works, but the app doesn't open.** The phone was probably locked. Open the app from the home
screen.

**"Can’t Open This Page", or an empty page.** Open the site's address in Safari on the iPhone, such as
`http://192.168.1.20:3000`.

- If Safari can't open it either, check that the site is running, that both devices are on the same Wi-Fi,
  and that the Mac's firewall allows Node. Some guest networks keep devices apart.
- If Safari can, turn on **Settings → Privacy & Security → Local Network** for the app.
- The Mac's address is built into the app. When it changes, install the app again.
- The commands use the Mac's `en0` address, which is normally Wi-Fi. If yours is different, set the
  address yourself: `EXPO_PUBLIC_WEB_URL=http://192.168.1.20:3000`.

**The app closes right after opening, or iOS says it is no longer available.** The 7 days are over.
Install it again.
