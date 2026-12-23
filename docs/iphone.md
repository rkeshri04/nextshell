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

## Problems and fixes

**"No code signing certificates are available to use."** Follow [Once for each Mac](#once-for-each-mac).

**Xcode can't register the bundle ID, or says it isn't available.** Someone else has it. Choose another
one. If you had already built the app, first delete the `ios` folder, which is generated
(`apps/demo-native/ios` for the demo).

**"Signing for … requires a development team."** Open the `.xcworkspace` in the `ios` folder in Xcode,
select the app under **Targets**, and choose your team under **Signing & Capabilities**. Then run the
command again.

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
