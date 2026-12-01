# Greenline iOS / App Store setup

This project is prepared to build an iOS app with Capacitor and Codemagic. The iOS native project is generated during the cloud build, so a Mac is not needed on your PC.

## Before the first Codemagic build

1. Enroll the legal entity that provides Greenline in the Apple Developer Program and create an App Store Connect app record. Apple calls out financial apps and apps that require sensitive information for legal-entity submission.
2. Register this bundle ID in Apple Developer: `com.simpleai.budget`. If you change it, change `appId` in `capacitor.config.json` and `bundle_identifier` in `codemagic.yaml` to match.
3. In Codemagic, add the App Store Connect integration named `Simple AI ASC Key` (or update the YAML to the exact integration name you use). Add App Store distribution signing for this bundle ID. If Codemagic already has the Apple API integration, use its existing name.
4. Create the Codemagic variable group `greenline_app` with:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_FUNCTIONS_BASE_URL` — the deployed Netlify site URL, such as `https://your-site.netlify.app`
   - `VITE_PRIVACY_POLICY_URL` — a public URL for your published privacy policy
5. Set `APP_STORE_APPLE_ID` in `codemagic.yaml` to the numeric Apple ID shown in App Store Connect. The first app version and listing metadata must be configured in App Store Connect.
6. Configure the backend secrets from `.env.example` in Netlify. The iOS app still calls the Netlify functions for Plaid operations and account deletion.
7. Use Plaid Production credentials and approval before allowing real bank connections. Sandbox credentials are for testing and are not suitable for launch.

The Codemagic workflow builds a signed IPA and uploads it to TestFlight. It does not release the app to the public App Store. Review the TestFlight build and complete the App Store listing, privacy declarations, screenshots, age rating, review notes, and export-compliance answers in App Store Connect before submitting for review.

## App Review items to complete

- Publish and link a privacy policy that accurately explains the data Greenline and its providers collect, use, retain, and delete. The app exposes the configured policy link in Settings.
- Complete App Privacy disclosures for account email, bank account and transaction data, and any other data actually collected. Confirm current practices with Supabase, Plaid, Netlify, and any email provider.
- Provide App Review with working credentials and instructions for reaching the budget and bank-link flows. A demo account or demo-bank path can help reviewers.
- Verify Plaid Link on a physical iPhone. This project uses the web Plaid Link integration; if it is unreliable in WKWebView, a native Plaid Link SDK integration may be needed before submission.
- Apple reviews apps under its minimum-functionality guidance. This app has useful budgeting features, but acceptance of a web-based app inside a native shell is not guaranteed.
- Set the category, support URL, privacy-policy URL, screenshots, description, and age rating in App Store Connect. Use a support email you monitor.

## Build locally

On a Mac with Xcode installed:

```sh
npm install
npm run build
npx cap add ios
npx cap sync ios
npx capacitor-assets generate --ios --iconBackgroundColor '#0f1512' --splashBackgroundColor '#0f1512'
npx cap open ios
```

After the first `cap add ios`, keep the generated `ios/` directory in source control if you want to edit native project settings directly. Codemagic will reuse it on later builds.
