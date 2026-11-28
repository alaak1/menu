# MenuNest implementation progress

## Plan

1. Inspect and preserve the workspace; initialize a strict TypeScript Expo Router application.
2. Establish shared design tokens, accessible components, theme preferences, query caching, environment validation, and persistent authentication.
3. Implement a normalized Supabase schema, explicit grants, household RLS, private Storage, transaction-safe recipe/planner operations, and secure invitations.
4. Implement registration/login, household creation/joining, switching, owner member management, and session recovery.
5. Implement food CRUD/duplication, category and ingredient management, ingredient-aware search, favorites, details, and image selection/compression/upload/cleanup.
6. Implement week/day navigation, meal slots, servings, replace/duplicate/remove, day/week copying, and confirmed week clearing.
7. Implement tested grocery aggregation/conversions, independent manual items, purchased state persistence, progress, and sharing.
8. Verify types, lint, unit tests, database isolation tests where infrastructure is available, and Expo bundles. Document setup and remaining external prerequisites.

## Completed

- Read the full supplied brief and inspected the initially empty repository.
- Preserved the existing credentials note and excluded it and environment files from version control.
- Checked current official Expo and Supabase documentation.
- Initialized Expo SDK 58 / React Native 0.88 / React 19.3 with strict TypeScript, Expo Router, and the requested data/form libraries.
- Implemented authentication, household creation/joining/switching, owner/member management, expiring single-use invitations, and profile editing.
- Implemented recipe CRUD/duplication, favorites, search and categories; centralized reusable ingredients with inline creation and category/aisle management.
- Implemented weekly/day/slot planning, servings, replacement/removal/duplication, day copying, previous-week copying, and confirmed clearing.
- Implemented grocery generation, explicit unit conversions, independent manual items, persistent purchased state, progress and plain-text sharing.
- Implemented gallery/camera selection, compressed JPEG previews/uploads with progress, private signed reads, image copy/replacement/deletion, and retryable cleanup.
- Added light/dark/system themes, bundled fonts, original app branding, responsive layouts, accessible controls, skeletons, empty states, and feedback.
- Created and tested the complete SQL migration, grants, RLS, scoped relational constraints, transactional RPCs, private Storage policies, and generated PostgreSQL-derived database types.
- Added README setup/migration/use/testing instructions and a non-destructive public-key connection diagnostic.
- User supplied `.env`; checked key presence/type without printing values. The initial missing-schema error was subsequently resolved when the base migration was installed; the live database and import are verified below.
- Added a workspace-local Node 24 runtime for the machine's otherwise unsupported Node 20; `scripts/use-local-node.ps1` selects it without changing the system installation.
- Imported the user-supplied `Home Menu - Starter Meals.xlsx` into the existing Dahuff household through the already authenticated, linked Supabase CLI. No local database password note was read or used.
- Validated all 100 meals, 103 reusable ingredients, and 514 recipe ingredient rows. Exact filename-stem matching found 83 images in the supplied images folder, with no ambiguous matches. The 17 meals without photos use the existing placeholder.
- Resized and compressed the 83 photos to JPEG at a maximum 1200px edge, keeping their meal-name basenames. Uploaded approximately 9.14MB into Dahuff's private household-scoped Storage folder. Original workbook and images were preserved.
- Saved the atomic, repeatable seed SQL in `supabase/imports/20261128_starter_meals.sql`. Tested application validation, rollback when photos are missing, and repeat execution without duplicate records against an isolated PostgreSQL database.
- Verified the committed live database: 100 meals, 103 ingredients, 514 ingredient rows, 83 image objects, zero broken image links, zero meals without ingredients, and a private image bucket. Category counts: Breakfast 20, Lunch 30, Dinner 20, Snacks 15, Desserts 10, Drinks 5. Reports are in `outputs/home-menu-import-20261128`.

## Architectural decisions

- Expo Router with React Native primitives; no separate runtime backend or paid services.
- Household ID participates in relational constraints, cache keys, RLS, and private image paths.
- Database RPCs handle operations that must be atomic; direct client operations remain subject to RLS.
- Grocery calculation is a pure domain module. Compatible mass/volume conversions use explicit factors; pieces/packs stay independent.
- Missing configuration renders an actionable setup screen, never a simulated connected application.

## External prerequisites

- The database schema is now present in the user's linked project. The earlier proposed password-based administrative connection was rejected and was never executed; the later meal import used the user's existing authenticated CLI connection after they supplied their workbook and photos for seeding.
- Complete device acceptance checks for registration/email delivery and shared household behavior. Live Storage uploads and image links were verified during the import.
- Native gallery/camera verification requires a device or emulator.

## Validation

### Searchable planner dish picker

- Replaced the planner's unfiltered dish dropdown with a dedicated picker for adding and replacing meals. Search covers dish names, descriptions, and ingredients, and category chips combine with the search. Search/category controls remain visible while results scroll.
- Reused the existing server-side menu API for ten results per page, loading/error/empty feedback, and page resets when filters change. The selected dish is highlighted, and selection updates default servings before saving.
- The add-meal form no longer loads the entire catalog for its picker; replacement loads just the current dish to display its title.
- Corrected browser Next-field behavior in authentication by disabling the older automatic blur behavior explicitly, matching the existing native submit behavior.
- TypeScript, ESLint, all 62 tests, and final web/Android/iOS production exports passed. The browser walkthrough passed against the isolated database, covering paging, combined ingredient search/category filters, empty results, selected dish/default servings, adding and replacing a planned meal, and the existing authentication and app workflows. Reviewed the mobile picker screenshot.

### MenuNest branding and menu pagination

- Renamed the displayed application to MenuNest and used the user-supplied transparent house/bowl artwork for launcher icons, adaptive foreground, favicon, authentication/setup branding, and the menu welcome card. Preserved the original source image and added a repeatable asset generator.
- Kept the existing EAS project, slug, package identifiers, deep-link scheme, and local persistence keys so an APK update retains the installation and account.
- Menu browsing now requests ten recipes per page through `get_menu_page`, with Previous/Next controls, matching totals, stable ordering, and page resets when searching/filtering. Ingredient/title/description search, categories, and favorites are applied before paging.
- Recipe details request only the selected recipe and its ingredients; quick planner additions from Menu no longer request the full catalog.
- Deployed `202611280002_menu_pagination.sql` using the authenticated CLI. A SELECT-only live verification found ten pages of ten recipes, covering all 100 distinct seeded meals without overlap.
- TypeScript, ESLint, all 62 tests, and final web/Android/iOS production exports passed. Browser integration passed against an isolated migrated database, including 10/10/5 pagination, no full-catalog downloads from Menu, cross-page ingredient search, favorite filtering/removal, and the auth short-viewport/Next/Done checks.
- Reviewed the supplied logo, generated icon, mobile menu branding, and auth short-viewport screenshots. A new APK build/install is required for the launcher name and icon; no cloud APK build was started.

### Android preview APK setup

- Added an EAS `preview` profile for an installable standalone APK with Node 24 and the EAS preview environment.
- Added `.easignore` to exclude environment files, the local credentials note, local tooling, generated exports, workbook/import outputs, and database scripts from cloud build uploads.
- Documented Expo login/project linking, the two required public Supabase variables in EAS, the APK build command, signing prompts, and device installation in README.
- The existing EAS project is linked, and both public Supabase variables were added to the preview environment and verified against local configuration. The actual cloud APK build remains a user step; no cloud build was started.

### Authentication keyboard layout

- Added opt-in Android keyboard avoidance to the shared screen used by login and signup, alongside the existing iOS handling.
- Compact authentication branding and hide the introductory copy while the native keyboard is open. Keep forms scrollable and reveal the password/submit area after keyboard or content-size changes.
- Added name-to-email-to-password Next navigation, Done submission, native keyboard dismissal, field blur/ref integration, and disabled Android full-screen input editing.
- TypeScript, lint, all 53 tests and web/Android/iOS bundles passed. Browser short-viewport checks were prepared but their run was interrupted. Physical keyboard overlap on a device remains an acceptance check.

### Native startup fix

- Fixed the root layout's native startup crash at `window.addEventListener`: React Native defines `window` without browser event methods, so checking only for its existence was insufficient.
- Removed the duplicate browser connectivity effect and retained TanStack Query's platform-safe default event handling. Existing native AppState refresh behavior remains in the auth provider.
- Extracted the shared QueryClient configuration and added regression checks for startup with a native-style global window and browser offline/reconnect behavior.
- TypeScript, ESLint, all 53 tests, and web/Android/iOS exports passed for this fix. The follow-up browser walkthrough was interrupted by the user; native device reload remains an acceptance check.

- TypeScript strict check passed.
- ESLint and final formatting checks passed.
- 53 tests passed across grocery math, unit/serving rules, calendar dates, forms, query startup, full unmodified PostgreSQL migrations, grants/RLS, household isolation, invitations, Storage paths (including a preexisting permissive policy), RPC rollback, cleanup, and deletion behavior.
- Browser integration walkthrough passed against an isolated migrated PostgreSQL database. All requests to the configured Supabase origin were intercepted; no live accounts or records were created. Tested sign-in, household creation, recipe/inline ingredient creation, photo selection/compression/upload/private reads/copy, planner servings, groceries, persisted checks after reload, manual extras, duplication, invitations, and theme/layout variants.
- Web, Android and iOS production exports passed. These validate bundling, not on-device camera behavior.
- Expo Doctor: 20/20 checks passed.
- npm audit: zero vulnerabilities after a scoped minimatch tooling override.
- Reviewed mobile, desktop, grocery and dark-theme screenshots under ignored `.local/screenshots`.
- Final `npx expo start --offline --port 8081` launch check passed using the local Node 24 runtime. Metro reported `packager-status:running`; the verification server was then stopped to leave the default port available.
