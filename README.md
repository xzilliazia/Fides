# Fides

Fides is a mobile prototype for laboratory equipment access and reservation workflows.

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

This project uses [Expo Router](https://docs.expo.dev/router/introduction) with routes in `src/app`.

## Main features

- **QR/barcode scanner:** Scan an equipment label to view its record and request a loan. Scanned links are never opened automatically.
- **Equipment loans:** Borrowers can track requests and due dates. Front Office approves loans, sets the seven-day due date, and confirms physical returns.
- **Local authentication:** Fingerprint or Face ID gates sensitive loan actions and access to SecureStore. Token fields stay masked.
- **Device tools:** Location, document picker, haptic feedback, and push-notification test are grouped under **Fitur lainnya**.

## Supabase equipment setup

1. Apply `supabase/migrations/20261219143000_equipment_loan_workflow.sql` to the Supabase project.
2. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env`.
3. Add real equipment rows to `public.equipment`. Each `asset_code` must exactly match the QR/barcode value; do not add sample inventory as production data.
4. Assign Front Office access through Supabase Auth **app_metadata** with `role: "front_office"`. Make this change with a trusted admin process, never from the mobile app's user-editable metadata.
5. Sign out and back in after changing the role so the user's access token contains the updated app metadata.

For a non-production test, run `supabase/demo_equipment.sql` after the migration. Its fake asset codes are `DEMO-FIDES-001` through `DEMO-FIDES-005`; use those exact values in test QR codes. Do not use these records as real inventory.

The database enforces borrower ownership and Front Office decisions with row-level security and transactional RPC functions. Only Front Office accounts can approve loans or confirm returns. Approval sets the due date to seven days later; an item stays unavailable until Front Office confirms its physical return.

Borrowers can enable a local due-date reminder from **Peminjaman saya**. This reminder is scheduled on that device after the user opens the loans screen and grants notification permission. Status-change push notifications still need a trusted server-side sender and are not configured by this client.

The migration adds tables and does not alter existing data. To roll back the app release, disable these routes and keep the tables. Do not drop loan tables after real requests exist; that requires a separately approved data-retention plan.

## Notifications

- **Local:** Open **Notifikasi** to send an immediate alert, schedule a 10-second reminder, or cancel demo reminders by ID.
- **Remote push:** Open **Uji push notification**, register the device, copy its Expo Push Token, and send a test from [Expo Push Tool](https://expo.dev/notifications). Use `{"screen":"/local"}` as the data payload to open the local notification screen.

Remote push requires an EAS project ID and platform credentials. Configure `extra.eas.projectId` and build a development client; Expo Go on Android supports local notifications but not remote push. Face ID also requires a development build on iOS.
See the [versioned Expo Notifications guide](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/) and [push setup guide](https://docs.expo.dev/push-notifications/push-notifications-setup/).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
