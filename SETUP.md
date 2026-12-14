# Sample Tracker: setup from your Android phone

Use Chrome. About 20 minutes, once.

## 1. Put the app on GitHub
1. Unzip the download in your Files app.
2. On github.com, create a new **public** repository called `sample-tracker`.
3. **Add file > Upload files**, choose all the unzipped files, then **Commit changes**.
4. **Settings > Pages**: Source "Deploy from a branch", branch `main`, folder `/ (root)`, **Save**.
5. After a minute or two your app is at `https://YOUR-USERNAME.github.io/sample-tracker/`

## 2. Create the shared database (free, no card needed)
1. Go to console.firebase.google.com and create a project (Analytics not needed).
2. **Authentication > Get started > Email/Password > Enable**.
3. **Authentication > Users > Add user**: the one email and password all 3 phones will use.
4. **Authentication > Settings > User actions**: untick **Enable create (sign-up)**.
5. **Firestore Database > Create database**: location `africa-south1`, production mode.
6. Firestore **Rules** tab: paste the text of `firestore.rules`, change `CHANGE-ME@example.com`
   to your shared email (all lowercase), then **Publish**.
7. **Project settings (gear) > Your apps > Web (</>)**: register the app and copy
   `apiKey`, `authDomain`, `projectId` and `appId`.
8. On GitHub, open `config.js`, tap the pencil, paste the four values between the quotes, commit.

These four values are safe to be public; the rules and password protect the data.

## 3. Install on each of the 3 phones
1. Open your app address in Chrome.
2. Menu (three dots) > **Add to Home screen** / **Install app**.
3. Sign in with the shared email and password.
4. On one phone, tap **Team** and type the three names.

Note: entries typed before step 2 was finished stay on that phone and are not copied across.
