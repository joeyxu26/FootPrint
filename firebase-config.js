/* Shape Walk sign-in settings.
   Leave this as null and the app runs without accounts (everything stays on the phone).
   To turn on Google / Apple sign-in and the community section, follow SETUP-LOGIN.md and paste
   your Firebase web app config below. These values are not secret: they only identify your project;
   the security rules in firestore.rules decide who can read and write what. */
window.SHAPEWALK_FIREBASE = null;

/* Example — replace null above with something like this:
window.SHAPEWALK_FIREBASE = {
  apiKey: 'AIza...',
  authDomain: 'your-project.firebaseapp.com',
  projectId: 'your-project',
  appId: '1:1234567890:web:abc123',
  appleEnabled: false, // set to true once "Sign in with Apple" is set up (needs an Apple Developer account)
};
*/
