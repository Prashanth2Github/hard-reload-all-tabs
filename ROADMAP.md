# Roadmap

Version 1 is free and stays fully working. Nothing here is built.

## Pro ideas

- **Reload profiles:** saved sets such as "staging dashboards", each with patterns, mode and delay, run in one click.
- **Calendar schedules:** "every weekday at 9:00", "only between 08:00 and 18:00".
- **Rule sync:** site rules across devices (within `storage.sync` limits, about 100 KB in total and 8 KB per item).
- **Change watching:** reload, compare a chosen part of the page and alert on change. Needs `notifications` and page access, as optional permissions.
- **Unsaved-input guard:** stop auto-reload when a page has unsaved form input. Needs the `scripting` permission and website access, both as optional permissions, plus an updated privacy policy and store justifications.
- **Stop conditions:** stop after N reloads, at a time, or when text appears.
- **Per-rule shortcuts and a reload history.**

Smaller free improvements: more languages, more than one auto-reload preset set, a "reload errored tabs" action.

## Adding payments later

The Chrome Web Store no longer processes payments, so you need an outside provider.

1. **Merchant of record** (Paddle, Lemon Squeezy): they handle sales tax and VAT. Usually the simplest choice for one developer.
2. **Stripe** with a small server of your own: more control, but tax and licensing are your job.
3. **ExtensionPay:** quick to add, but it is a third-party library, which version 1 deliberately avoids.

A typical flow: the user buys on your website, gets a license key, pastes it into the settings page, and the extension checks it with your server and caches the result.

Before shipping it:

- Update the privacy policy and the store data usage answers: a license check sends data off the device.
- Request the license server's host as an optional permission.
- Say clearly in the listing what is paid.
- Keep all version 1 features free, and keep working offline when a check fails for a while.
- Keep every script inside the package. Remote code is not allowed.
