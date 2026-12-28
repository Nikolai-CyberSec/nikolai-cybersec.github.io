# Security Lab: Network Privacy Policy

Effective date: December 27, 2026. Publisher contact: {{CONTACT}}.

Security Lab: Network is an app for iPhone and iPad. It stores your course activity on your device: lesson and quiz progress, practice
results, streaks and your settings. The app uses this to keep your place and remember your preferences. The app has no account,
no ads and no analytics, and it does not give the publisher a copy of your study activity. Your device may include app data in a
backup according to its system settings.

**Age range.** Starting with build 8 of version 0.4.0, the app can request your age range from the system. Earlier builds never
request it. Each time the app starts on iOS or iPadOS 26.2 or later, it checks whether the system reports that a law requires this
request, based on your location and account settings. Only then does the app request the range, once per start. Depending on your
region and settings, the system may ask you first or share the range automatically. The app receives a range, not your exact age
or date of birth.

If the range starts at 13 or older, nothing changes. If it starts below 13 or has no lower limit, the app hides the feedback form
and sends no feedback until the app closes. If the system doesn't require the request, you don't share a range or the check fails,
the feedback form stays available. The form is hidden while the app waits for the system's answer. Lessons and purchases don't
depend on your age range.

The app keeps only a yes-or-no decision about the feedback form, in memory, until it closes. It does not save your age range or
send it to us or anyone else.

**Feedback.** The app connects to the internet for feedback only when you press Send on the feedback screen. It then sends
your message, the topic and importance you chose, the app name and version, the platform and a random number created for this
installation, which limits repeated sending. Do not put passwords, keys or personal data in a message. The data is stored with
our database provider, Supabase, on servers in the United States, and the provider also processes technical request data such as
your IP address. We use feedback to fix and improve our apps and to respond to requests. Feedback is stored without a
fixed automatic deletion period. You can request deletion as described below.

**Purchases and paid modules.** The first three modules are free. A one-time purchase through the App Store unlocks the remaining
modules. Apple handles your payment. The publisher does not see your card or payment details. At startup, the app asks the App
Store for the price and whether you own the course. To deliver a paid module after you buy or restore access, the app sends the
App Store's signed record of your purchase, the product, the app identifier and the requested module to our delivery server. The
server checks Apple's signature without contacting Apple before returning the module. It stores the original transaction identifier
and a one-way hash of it, the product, the purchase time, when the server first and last handled the purchase, and which modules
were downloaded and when. If Apple notifies the server about a refund or revoked purchase, it stores that too. We use these
records to limit repeated downloads, handle refunds and answer support requests. The server does not store the signed purchase
record itself. Records have no fixed automatic deletion period. You can request deletion as described below. The server provider
also processes technical request data such as your IP address.

If paid modules are already on your device, the app also asks the server for their latest versions. That request contains the app
identifier and the store, not the purchase record. If a module has an update, the app downloads it as described above. The app
stores the signed purchase record in a file excluded from backups. The App Store can provide it again after you reinstall the app.
Downloaded modules are excluded from backups.

**Security.** The app sends feedback and purchase requests over encrypted connections (HTTPS). The key built into the app can add
feedback but cannot read stored feedback or purchase records.

**Your choices.** To clear your study progress, open Progress, Settings, Reset progress. Deleting the app removes its data from your
iPhone or iPad. Offloading the app keeps its data. Files you export are stored where you choose and can be deleted there. Source
links open in your browser, which has its own privacy policy. To ask for your feedback messages or purchase records to be deleted,
write to the contact address above. Include the text of the message, or the order ID and purchase date from Apple's receipt.

**Children.** The app is intended for adults learning software security. It is not directed at children.

**Changes.** If this policy changes, the new version is published at the same address with a new effective date.
