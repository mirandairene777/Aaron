# Aaron

A calorie and nutrition tracker with Irene as its AI coach.

## Local setup

Use a Node version supported by Expo SDK 58, such as Node 24 LTS. Run `npm ci`, copy `.env.example` to `.env`, and fill in the Supabase project URL and anon key. Run `npm start` to launch Expo and `npm run typecheck` to check TypeScript.

## Database

Link the Supabase CLI to the Aaron project, then run `supabase db push --dry-run` and `supabase db push`. The migration creates the four user-owned tables, backfills profiles for existing accounts, and initializes the private meal photo bucket and Food Wrapped RPC. Store meal photos below the authenticated user's UUID folder. The leaderboard uses the most recent non-null emoji for each dish.

If Supabase requires email confirmation, confirm the address from the email before signing in. New accounts complete onboarding before opening the tabs.
## Meal scanner

The hosted analyze-meal function validates Supabase sessions and uses GEMINI_API_KEY from Supabase Edge Function secrets. Never add that secret to the Expo environment. Deploy it with supabase functions deploy analyze-meal --use-api. The scanner uses Gemini 3.5 Flash-Lite and Open Food Facts for barcode product lookup.

The 25-scan allowance resets at midnight UTC. Corrections and requests that reach Gemini consume an allowance slot, whether or not the meal is logged. Uploaded meal photos use private object paths under the owner ID.

Daily targets use Mifflin-St Jeor and adult dietary reference intakes. Fiber and potassium use adequate intakes. Scan results and daily targets are estimates.
## Dashboard and daily audit

Today and Irene share the selected calendar date. Meal time boundaries follow the device time zone. The daily audit uses GEMINI_API_KEY in the hosted function environment. Deploy with supabase functions deploy ask-irene-daily --use-api after applying the dashboard migration.

Step sync uses the device pedometer when available. iOS can read the day’s device history, while Android records steps while Aaron is open. Calories burned are an activity estimate based on walking cadence and the profile weight.
## Native preview builds

Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in the corresponding EAS environment. Link this checkout to your EAS project when prompted, then run:

```sh
npx eas-cli build --platform android --profile preview
```

The preview profile outputs a direct-install APK. The production Android profile outputs an app bundle. Development builds include Expo Dev Client.

Irene can schedule optional lunch and dinner reminders at 12:30 PM and 7:30 PM on this device. Turn them on or off from Profile & Settings. Reminders use device time and are available on Android and iOS. Android may deliver them later when the system delays alarms.
