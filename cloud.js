/* Shape Walk cloud: optional sign-in (Google, Apple) and the community feed, via Firebase.
   Nothing here loads until firebase-config.js holds your project's settings. Without them the app
   works exactly as before, with everything kept on the phone. */
(() => {
  'use strict';
  const CFG = window.SHAPEWALK_FIREBASE;
  const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
  let auth = null, db = null, ready = null, redirectError = null;

  function load(src) {
    return new Promise((res, rej) => {
      if (document.querySelector(`script[src="${src}"]`)) { res(); return; }
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('sdk'));
      document.head.appendChild(s);
    });
  }
  function init() {
    if (!CFG || !CFG.apiKey) return Promise.resolve(false);
    if (ready) return ready;
    ready = (async () => {
      if (!window.firebase || !window.firebase.auth) {
        await load(SDK + 'firebase-app-compat.js');
        await Promise.all([load(SDK + 'firebase-auth-compat.js'), load(SDK + 'firebase-firestore-compat.js')]);
      }
      const { appleEnabled, ...conf } = CFG;
      const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(conf);
      auth = app.auth(); db = app.firestore();
      try { await db.enablePersistence({ synchronizeTabs: true }); } catch {} // offline writes queue up
      try { await auth.getRedirectResult(); } catch (e) { redirectError = e; }
      return true;
    })().catch((e) => { ready = null; throw e; });
    return ready;
  }
  const users = (uid) => db.collection('users').doc(uid);
  const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
  const millis = (t) => (t && t.toMillis ? t.toMillis() : typeof t === 'number' ? t : Date.now());

  window.ShapeCloud = {
    configured: () => !!(CFG && CFG.apiKey),
    appleEnabled: () => !!(CFG && CFG.appleEnabled),
    init,
    takeRedirectError() { const e = redirectError; redirectError = null; return e; },
    onUser(cb) {
      init().then((ok) => { if (ok) auth.onAuthStateChanged(cb); else cb(null); }).catch(() => cb(null));
    },
    /** Pop-up first (works on any host); falls back to a full-page redirect where pop-ups can't open. */
    async signIn(which) {
      await init();
      let p;
      if (which === 'apple') { p = new firebase.auth.OAuthProvider('apple.com'); p.addScope('email'); p.addScope('name'); }
      else { p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); }
      try { return (await auth.signInWithPopup(p)).user; }
      catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) {
          await auth.signInWithRedirect(p); return null;
        }
        throw e;
      }
    },
    signOut: () => (auth ? auth.signOut() : Promise.resolve()),

    /* ---------- your own data (only you can read or write it) ---------- */
    async loadMine(uid) {
      const [d, w] = await Promise.all([users(uid).get(), users(uid).collection('walks').get()]);
      return { data: d.exists ? d.data() : null, walks: w.docs.map((x) => x.data()) };
    },
    saveMine: (uid, data) => users(uid).set({ ...data, updated: stamp() }, { merge: true }),
    saveWalk: (uid, rec) => users(uid).collection('walks').doc(rec.id).set(rec),

    /* ---------- community (read by signed-in people; never includes places or routes) ---------- */
    setProfile: (uid, p) => db.collection('profiles').doc(uid).set({ ...p, updated: stamp() }),
    removeProfile: async (uid) => {
      await db.collection('profiles').doc(uid).delete().catch(() => {});
      const mine = await db.collection('feed').where('uid', '==', uid).get();
      await Promise.all(mine.docs.map((d) => d.ref.delete()));
    },
    post: (uid, ev) => db.collection('feed').add({ uid, name: ev.name, kind: ev.kind, title: ev.title, face: ev.face || '', special: ev.special || '', at: stamp() }),
    async feed(n = 40) {
      const q = await db.collection('feed').orderBy('at', 'desc').limit(n).get();
      return q.docs.map((d) => ({ id: d.id, ...d.data(), at: millis(d.data().at) }));
    },
    async leaders(field, n = 25) {
      const q = await db.collection('profiles').orderBy(field, 'desc').limit(n).get();
      return q.docs.map((d) => ({ uid: d.id, ...d.data() }));
    },

    /** Removes everything stored for this account, then the account itself. */
    async deleteAccount(uid) {
      const walks = await users(uid).collection('walks').get();
      await Promise.all(walks.docs.map((d) => d.ref.delete()));
      await users(uid).delete().catch(() => {});
      await this.removeProfile(uid);
      await auth.currentUser.delete(); // may ask you to sign in again first (auth/requires-recent-login)
    },
  };
})();
