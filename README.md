# MenuNest

A shared household recipe book, weekly meal planner, and automatic grocery list. Built with Expo SDK 58, React Native, strict TypeScript, Expo Router, Supabase, TanStack Query, React Hook Form, and Zod. The application uses the configured Supabase project directly; there is no additional runtime backend or paid API.

## Start here

Requirements: Node **24 LTS** (or a supported Node 22 release >=22.13), npm, and Expo Go matching SDK 58. The existing machine has Node 20, which is too old for SDK 58. A local Node 24 runtime was installed under ignored `.local/tooling` during implementation. In PowerShell you can use it without changing the system installation:

```powershell
. .\scripts\use-local-node.ps1
npm ci
npx expo start
```

On a fresh checkout, install Node 24 LTS first. Alternatively bootstrap the local runtime using `npm install --prefix .local/tooling node@24`, then dot-source the script above. Open the QR code with Expo Go on your phone, press `a` for an Android emulator, or `w` for the web app. iOS simulator builds require macOS. Keep the phone and development computer on the same network. Camera testing needs a physical camera.

## Supabase configuration

Create `.env` from `.env.example` only if you do not already have `.env`. Never overwrite an existing environment file. Add the public project values from **Project Settings → API**:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=YOUR_PUBLISHABLE_OR_LEGACY_ANON_KEY
```

These exact names are required. Publishable keys and legacy JWT keys with the `anon` role are accepted. Secret keys and service-role keys are rejected. The app shows setup instructions if configuration is absent or invalid. Environment files and the existing local credentials note are ignored by Git. Restart Metro after editing `.env`.

### Apply the migration to your existing project

The public URL and publishable key **cannot administer PostgreSQL or apply migrations**. The migration is version-controlled at [`supabase/migrations/202611280001_home_menu.sql`](supabase/migrations/202611280001_home_menu.sql).

Choose one method:

1. **SQL Editor:** open your existing Supabase project, open SQL Editor, paste the entire migration and run it once. It creates application tables, enums, constraints, indexes, timestamps, RLS policies, grants, RPCs, the profile trigger, and the private `food-images` bucket. Do not rerun it after success: subsequent changes belong in a new migration. Keep any preexisting application schemas backed up before deployment; the migration expects its named objects to be new.
2. **Authenticated CLI:** install/use the Supabase CLI, authenticate to your account, link the existing project, inspect the proposed migration, then push:

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --dry-run
   npx supabase db push
   ```

   Supply database authentication through the CLI's secure prompt or an approved environment variable. Keep administrative credentials out of source files, shell history, and all `EXPO_PUBLIC_*` variables. If the migration was already applied manually, reconcile its history with `npx supabase migration repair --status applied 202611280001` before future CLI pushes.

The project's disabled automatic API access is accounted for with explicit grants to `authenticated`. Every application table has RLS enabled. Ensure **public** remains in the Data API's exposed schemas. Reload the API schema cache if the dashboard reports stale function metadata: `notify pgrst, 'reload schema';`.

### Authentication settings

Enable the Email provider in Supabase Auth. Keep email confirmation enabled for production, configure the Site URL to an address you control that explains returning to the app, and configure email delivery appropriate to your household. Registration shows a confirmation message; after confirming in email, return to MenuNest and sign in with email/password. Invitations require a confirmed email. Invitations use a pasted code, so they do not depend on deep-link configuration or paid email services.

Enable auth rate limits appropriate to the project. Expo Go supports the auth flow without custom native builds. There are no embedded demo credentials, automatic remote seed users, or service-role keys.

### First use

1. Create an account, confirm your email, and sign in.
2. Create a household; six menu categories and seven grocery aisles are created atomically. Or paste a secure invitation code to join an existing household.
3. Create a recipe. Add reusable ingredients inline, choose their grocery aisle/unit, add a photo, and save.
4. Add recipes to a week, day, and meal slot. Adjust selected servings with **Adjust or replace**.
5. Open Groceries for that week. Check purchased items, add independent extras, and share a plain-text list.
6. Household owners can create/revoke invitations and remove members in Settings. Members can leave; owners cannot be removed. A user may switch between multiple households.

## Included functionality

- Image-based food catalog with server-side pages of ten recipes; ingredient/title/description search; categories; shared favorites; details with scaled ingredient previews; create/edit/duplicate/delete recipes.
- Central ingredient catalog with case-insensitive uniqueness, default units, editable names/aisles, and protected deletion for referenced ingredients. Custom menu categories and grocery aisles.
- Monday-based weekly planning with previous/current/next navigation, multiple dishes per slot/day, servings, replace/remove/duplicate meals, day duplication, previous-week copy, and confirmed week clearing.
- Automatic grocery aggregation, grocery aisles, persistent checkboxes and progress, independent editable manual extras, text sharing, and optimistic checkbox/favorite updates with rollback.
- Persistent sign-in, household creation/join/switching, owner/member roles, private household images, member management, and secure single-use email-restricted or unrestricted invitation codes.
- Gallery/camera selection, preview, JPEG compression, maximum 1200px edge, 2MB upload limit, upload progress/errors, image replacement/deletion, and a retryable cleanup queue.
- Light/dark/system theme, bundled fonts, safe areas, responsive cards, accessible controls, reduced-motion-aware skeletons, empty states, pull-to-refresh, and error/success feedback.

## Architecture and data rules

```text
app/                          Expo Router routes and protected navigation
src/components/               Shared UI and private image component
src/features/auth/            Persistent session lifecycle and sign-in
src/features/household/       Household selection, onboarding, and invitations
src/features/menu/            Menu, details, recipe form, favorites
src/features/ingredients/     Reusable ingredient form
src/features/planner/         Calendar navigation and meal assignment
src/features/groceries/       Pure calculation, grocery screen, manual items
src/features/settings/        Profile, themes, categories, household management
src/hooks/                    Query keys, mutations, cache invalidation
src/services/                 Typed Supabase operations and image pipeline
src/lib/                      Environment validation, client, Zod schemas
src/theme/                    Central colors, fonts, spacing tokens
src/types/                    Domain and generated database types
src/utils/                    Local calendar date arithmetic
supabase/migrations/          SQL source of truth
tests/                        Domain tests and real PostgreSQL authorization tests
scripts/                      Type generation, diagnostics, browser verification
```

Household IDs are part of composite foreign keys: an ingredient, category, recipe, week, or meal cannot reference another household's rows, including when a user belongs to both households. Security-definer functions have an empty search path, explicit authorization checks, and restricted execute grants. Direct membership/owner mutation is not granted to clients. Invitations have 256-bit random codes; only SHA-256 hashes are stored, expiration and verified recipient email are checked, and acceptance uses a row lock for single-use semantics. Recipe and plan copy functions are transactional. Owners retain the sole owner role; transferring ownership or deleting an entire household is not exposed in the app.

Grocery quantity is `recipe quantity × planned servings ÷ recipe default servings`. Canonical mass is grams, volume is milliliters, and pieces/packs remain separate. Explicit culinary conversions: **1 cup = 240ml, 1 tbsp = 15ml, 1 tsp = 5ml**. Mass is never converted to volume or count. Generated purchase state is keyed by week + ingredient UUID + canonical unit and remains checked when the quantity changes. Clearing/copying planned meals preserves manual rows and purchase state; removing a recipe removes its planned meals through foreign keys. Unused states do not appear in the current generated list.

Weeks are local calendar dates starting Monday, calculated at noon to avoid UTC and daylight-saving shifts. Date keys are ISO `YYYY-MM-DD` without timezones. No polling or realtime subscription is required: successful mutations invalidate the affected query; returning to the foreground and pull-to-refresh retrieve changes by other members. Server data is cached in memory for 60 seconds, retained up to 15 minutes, and cleared on account changes. Household selection and theme use local storage; auth sessions use AsyncStorage as in Supabase's React Native guide. Offline editing is not queued: failed writes report an error and can be retried.

Private photos use `household UUID/random UUID.jpg`. Signed read URLs last one hour and refresh after 45 minutes. Duplicating a recipe copies its image to a new object. Image replacement/deletion enqueues the old object for cleanup, which checks for remaining references before deleting. Settings provides retryable cleanup when a device loses connectivity. New uploads are removed if saving the recipe fails. Administrators should periodically review orphaned objects, especially if users are deleted directly through the Supabase dashboard.

Previously issued signed URLs remain valid until they expire; removing a member immediately blocks new authorized reads and signed-URL requests. Bundled Google fonts are loaded locally, so font rendering makes no runtime Google API request. A scoped `@expo/fingerprint` override selects minimatch 11 to address [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249); it is limited to Expo tooling and was checked with Expo Doctor and native/web bundling.

## Validation and developer commands

```sh
npm run typecheck
npm run lint
npm test
npm run check
npm run format
npx expo-doctor
npx expo export --platform web
npx expo export --platform android
npx expo export --platform ios
```

Tests include the brief's repeated chicken/rice example, mixed-unit aggregation, incompatible-unit rejection, serving math, invalid quantities, purchase state, independent manual items, local date boundaries, and form validation. PostgreSQL integration tests run the **unaltered migration** in PGlite with test-only representations of Supabase-owned `auth` and `storage` schemas. They exercise real grants, RLS, foreign keys, RPCs, invitation hashing/acceptance, role escalation denial, private storage paths, and transaction rollback. No live credentials or Docker are required for these tests. The managed Auth/Storage servers themselves still need live-project/device acceptance testing.

Generated database types can be refreshed locally from the migrated PostgreSQL catalog, without credentials:

```sh
npm run db:types:local
```

For canonical Supabase CLI output against the deployed schema, authenticate/link first, install the CLI, then run `npm run db:types`. Review the diff and run checks before committing. Generated column, enum, RPC, and relationship types are checked into `src/types/database.ts`.

Browser walkthrough (requires Chrome and a valid public `.env`):

```sh
npx expo export --platform web
npx tsx scripts/smoke-test.mts
```

This test intercepts **all** requests to the configured Supabase origin and executes API operations against an isolated migrated PostgreSQL database. It does not create users or write data in the live project. Screenshots are saved under ignored `.local/screenshots`. It verifies sign-in, household/recipe/inline-ingredient creation, planner servings, groceries, reload persistence, manual extras, recipe duplication, invitations, responsive layouts, and dark theme.

`node scripts/check-connection.cjs` checks live API reachability using only the publishable key and reports whether the household RPC is installed. It cannot apply migrations. A `PGRST202` response means the migration or schema cache setup remains outstanding.

## Delivery status

### Installable Android test APK

The `preview` profile in `eas.json` creates an APK for installation directly on an Android phone. It is a standalone preview build, so it runs without Expo Go or a running Metro server. It uses the configured Supabase project over the internet.

From PowerShell in this project directory:

```powershell
. .\scripts\use-local-node.ps1
npx eas-cli@latest login
npx eas-cli@latest init
```

Sign in to your Expo account (create one at expo.dev if needed), then create or link the MenuNest project when prompted. `init` writes the EAS project identifier into the app configuration.

In that project's Expo dashboard, open **Project settings → Environment variables**. Add these two variables to the **preview** environment with **Plain text** visibility, using the exact public values already in your local `.env`:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_KEY`

The local `.env` is intentionally excluded from the build upload, so setting those cloud values is required. Then start the build:

```powershell
npx eas-cli@latest build --platform android --profile preview
```

Allow EAS to generate an Android keystore when prompted. When the build finishes, open its APK download link on your phone, allow installation from that browser if Android asks, then install MenuNest. Sign in with your existing account to see the seeded household menu. For subsequent test APKs, run the same build command after making changes.

The app is linked to the existing EAS project. Both public Supabase variables have been added to the EAS preview environment and verified against the local configuration. No cloud APK build has been started by the agent. Rebuild the APK after these changes to include the MenuNest name, logo, and pagination.

See [`PROGRESS.md`](PROGRESS.md) for the exact checks completed and external setup still outstanding. Local tests and bundles do not substitute for applying the migration to the configured project and accepting gallery/camera behavior on your device.

## References

- [Expo SDK 58 documentation](https://docs.expo.dev/versions/v58.0.0/)
- [Supabase React Native authentication](https://supabase.com/docs/guides/auth/quickstarts/react-native)
- [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [Supabase database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
- [PGlite extensions for local PostgreSQL testing](https://pglite.dev/extensions/)

## Planner dish picker

When adding or replacing a planned meal, open **Dish** to search by dish name, description, or ingredient and filter by menu category. Results use ten-item server-side pages. Selecting a dish updates its default servings; you can adjust servings before saving.

## Branding

The supplied MenuNest artwork is preserved in `assets/menunest-source.png`. Run `npx tsx scripts/create-icons.mts` to regenerate the launcher, adaptive foreground, welcome-screen, splash artwork, and favicon assets. The existing EAS project, slug, package identifiers, deep-link scheme, and persisted data keys remain stable so APK updates keep the current installation and account.
