# Turning on sign-in and the community

Shape Walk works without accounts. When you add a Firebase project, it gains:

- **Continue with Google** (and later **Continue with Apple**). Each person's walks, calendar, milestones and saved drawings are kept with their account and follow them to a new phone.
- **Community:** an opt-in feed of milestones and special drawings, plus a leaderboard by streak, walks, distance and drawings. People choose a display name. Locations, routes and email addresses are never shared.

It takes about 15 minutes. Firebase's free plan is plenty for a class project.

## 1. Create the project

1. Go to https://console.firebase.google.com and click **Create a project** (Google Analytics isn't needed).
2. On the project page, click the **web** icon (`</>`) to add a web app. Name it "Shape Walk". You can skip "Firebase Hosting" here.
3. Firebase shows a `firebaseConfig` block. Copy its values into `firebase-config.js`, replacing `null`:

```js
window.SHAPEWALK_FIREBASE = {
  apiKey: 'AIza…',
  authDomain: 'your-project.firebaseapp.com',
  projectId: 'your-project',
  appId: '1:…:web:…',
  appleEnabled: false,
};
```

These values aren't secret. They only name your project. The security rules in step 4 decide who can read and write what.

## 2. Turn on Google sign-in

**Build → Authentication → Get started → Sign-in method → Google → Enable**, pick a support email, then **Save**.

## 3. Create the database

**Build → Firestore Database → Create database**. Choose **production mode** and a location near your users.

## 4. Publish the security rules

In **Firestore Database → Rules**, replace everything with the contents of `firestore.rules`, then click **Publish**. The rules make sure that:

- Each person's own data (`users/{id}`) can only be read or changed by them.
- A public profile exists only while someone has sharing switched on, and holds only a display name and totals.
- Signed-in people can read the feed, and can only post as themselves.

## 5. Put the app online

Sign-in needs your site's address on Firebase's allowed list.

**Recommended: Firebase Hosting.** Sign-in works most reliably here, including when pop-ups are blocked.

1. Install Node.js, then run `npm install -g firebase-tools` and `firebase login`.
2. In the `shape-walk` folder, run `firebase use --add` and pick your project, then `firebase deploy`.
3. Open the app at **https://your-project.firebaseapp.com**, the same address as `authDomain`. That address is already on the allowed list.

`firebase deploy` also publishes `firestore.rules`, so step 4 is done for you on later deploys.

**Netlify or another host instead:**

1. Add your address (for example `shapewalk.netlify.app`) under **Authentication → Settings → Authorized domains**.
2. Sign-in opens in a pop-up, which works in most browsers. If a phone blocks the pop-up, Shape Walk switches to a full-page sign-in. That's only dependable if you also do the proxy step:
   - Rename `_redirects.example` to `_redirects` and put your project ID in it.
   - Set `authDomain` in `firebase-config.js` to your Netlify address.
   - In Google Cloud console → **APIs & Services → Credentials**, open the "Web client (auto created by Google Service)". Add `https://shapewalk.netlify.app/__/auth/handler` under **Authorized redirect URIs**.

## 6. Apple sign-in (later, optional)

Apple requires a paid Apple Developer membership ($99/year), even for websites. When you have one:

1. In Apple Developer → **Certificates, IDs & Profiles**, make an **App ID** with *Sign in with Apple* ticked.
2. Make a **Services ID** (for example `com.yourname.shapewalk.web`), tick *Sign in with Apple* and click **Configure**. Then:
   - **Domain:** `your-project.firebaseapp.com`
   - **Return URL:** `https://your-project.firebaseapp.com/__/auth/handler`
3. Make a **Key** with *Sign in with Apple* and download the `.p8` file.
4. In Firebase → **Authentication → Sign-in method → Apple**, enable it. Enter the Services ID, your Team ID, the Key ID and the contents of the `.p8` file.
5. Set `appleEnabled: true` in `firebase-config.js` and upload it. The **Continue with Apple** button appears.

## Check it works

1. Open the app and go to **Progress**, where a sign-in card appears. Tap **Continue with Google**.
2. Your existing walks and milestones are merged into your account, and nothing on the phone is removed.
3. Open **Community** and switch on **Share my achievements**. Your next milestone shows up under **Latest**.
4. Sign in on a second phone: the calendar and saved drawings appear there too.

## What's stored

| Where | What | Who can see it |
|---|---|---|
| `users/{id}` | Walk log (date, distance, stars, which shape), milestones, sharing choice | Only that person |
| `users/{id}/walks` | Saved drawings, including their routes | Only that person |
| `profiles/{id}` | Display name and totals, only while sharing is on | Signed-in users |
| `feed` | Milestone and special-drawing posts, only while sharing is on | Signed-in users |

- **Turning sharing off** deletes the profile and that person's posts.
- **Delete my account and its data** (on the Community screen) removes everything stored for the account, then the account itself. Walks on the phone stay unless the person clears the app.
