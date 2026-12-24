# Future additions

**Status: ideas, nothing started.** Written in December 2026 at version 0.5, after adding the speech and
Live Activity plugins to a real app. That took about 770 lines in the site, and a good part of them would be
the same for any site. Items 1 to 3 would take those over.

## Next, such as for 0.6

### 1. Speech that takes less code

- **Download a language and wait for it.** One call that resolves once the language can be used, also if the
  page slept and missed the last `download` event.
- **Find a usable language.** Given `en`, prefer a variant that is already on the phone, then one to download.
- **Rejoin a session.** After a page loads again, carry on with the running session in one call.
- **The site's own data on a session**, such as `start({ language, data })`, given back by `getSession` and
  with each `text` and `gap`. Sites now have to remember themselves what a session belongs to.

### 2. Live Activities that are easier to keep track of

- **Names.** The site calls one "recording", and `show` starts it or updates the one that is there.
- **Leftovers.** End an activity whose app was closed, once the app opens again and what it showed is over.
- **Size.** Say how large a design is while developing, before it reaches the limit of about 3.9 KB.

### 3. A test helper for sites

A stand-in for the app in Playwright tests, which can answer plugin calls and send text, gaps and button
presses. Sites now have to imitate the app's messages by hand.

### 4. A second site for development

A `devUrl` in the config, and a way to switch to it in the installed app. One app then serves both sites, and
changes to the site need no new build. Plugins must be able to refuse the switch while they hold data that
isn't saved, and a release must not contain it.

### 5. Sites that are newer than the app

A site changes with every deploy, but an app stays old until its user updates it.

- **Report the app's version, its plugins and their methods**, so a site can hide a feature or use the old way.
  Now it only finds out when a call fails with `unknown-method`.
- **A minimum version**, set by the site, for the rare app that is too old to work with it.
- **A "Please update" screen** for those apps, with a link to the App Store. It must not interrupt something
  that is running, such as a recording.

This has to be in an app's first release, because apps without it can't be told to update.

## Later, each with a design of its own

### 6. Missing features

- **Signing in with Google and others.** It opens in the system browser, and the app doesn't get the session.
  This comes first, because many sites need it.
- **Downloads.** Save or share a file that the site offers.
- **Push notifications.** They could also update a Live Activity while the app is closed.

### 7. Ready for other people

- Publish the packages on npm.
- A command that sets up the app next to an existing site.
- Build and test Android, or say that nextshell is only for iPhones. Icons are SF Symbols, so Android also
  needs its own.

## Smaller things

- Ask before a sheet with typed text is swiped away.
- Keep waiting events on the phone for any plugin. Only speech does so now, and others lose them when the app
  closes.
- Don't lose the tap on a Live Activity button that has to start the app first.
- Show something useful without a connection, instead of only the error screen.
- Test on an iPad, and measure memory with many pages open.
- Test speech in a full hour with the phone locked, during a call, and with AirPods.
- Update [the limits](../limits.md) and [the decisions](../decisions.md): muting with `keepMicrophone`, views
  and buttons that open a page now work on an iPhone.

## Not for nextshell

How a site numbers and stores its text, how it recovers a recording, and what its Live Activity looks like.
