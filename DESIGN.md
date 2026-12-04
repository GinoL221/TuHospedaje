# TuHospedaje Technical Design System

This document translates the approved TuHospedaje brand into technical rules and records implementation status and debt. It does not define or override brand identity or the official Sprint acceptance criteria.

The original Digital House Sprint 1–4 PDFs define functional and academic requirements (#1–#35; only #19 is explicitly optional/non-evaluated). [product.md](product.md) summarizes that scope; the [traceability matrix](docs/markdown/compliance/close-user-story-gaps-traceability.md) records criterion evidence. The authority table below governs brand translation, not permission to replace official stories.

## Quick path

1. Read `docs/diseno/manual-identidad.md` for brand decisions.
2. Check the status in this document before treating a rule as shipped behavior.
3. Verify implementation claims against a named repository revision and its recorded checks; source presence does not prove a production deployment.
4. Check the official requirements reconciliation below before treating an implementation convention as academic compliance. Record deviations explicitly; do not promote them into brand rules or acceptance waivers.

## Authority and governance

| Priority | Source | Role |
|---:|---|---|
| 1 | `docs/diseno/manual-identidad.md` (Identity Manual v2.1) | Existing primary brand authority for identity, logo, color, typography, imagery, iconography, voice, and brand accessibility. |
| 2 | Published editorial PDF and official assets | Existing approved publication and materialized brand assets. They do not override the manual when a normative difference exists. |
| 3 | `DESIGN.md` | Technical translation of the manual; records product conventions, implementation status, and debt. |
| 4 | Repository at a named revision | Source of implementation. Code and revision-bound checks establish their stated scope, not deployment or a new brand rule. |

Brand changes require the approval process in [Identity Manual v2.1, section 9](docs/diseno/manual-identidad.md#9-gobernanza). Technical changes subordinate to the manual are recorded here. Do not present future work as implemented.

OpenPencil may produce approved structural directions. Impeccable may refine an accepted direction and support visual or accessibility review. Neither tool has brand authority. Assign file ownership before parallel work.

## Status legend

| Status | Meaning |
|---|---|
| **Implemented** | Recorded as implemented in the repository within the cited check's scope; does not itself establish current-SHA academic acceptance or deployment. |
| **Partially implemented** | Present but incomplete, inconsistent, or awaiting stated verification. |
| **Target** | Approved direction that is not implemented. |
| **Proposal — pending approval** | Candidate rule or value; not approved, not an implementation instruction. |
| **Not supported** | Explicit current product limitation; does not waive an official requirement. |

Existing component checks and adoption entries below retain their historical scopes. This documentation reconciliation reruns none of those checks and does not establish a new verification date or SHA for them.

## Brand translation

The rules in this section come from the identity manual. Product conventions are documented separately.

### Logo

Use only official assets. Preserve proportions, colors, transparency, and composition; never reconstruct, recolor, filter, shadow, outline, crop, or rearrange them.

| Variant | Intended context | Minimum digital size |
|---|---|---:|
| Isologotype | Header, Footer, institutional signature, and wide compositions | `140px` wide |
| Logotype | Horizontal spaces where the brand is already contextualized | `120px` wide |
| Isotype | Favicon, avatar, and constrained spaces; provide a visible or accessible brand name when context is insufficient | `24x24px` |
| Imagotype | Vertical compositions, presentations, and centered placements | `96px` wide |

Maintain at least `1x` clear space on every side, where `x` is the rendered capital `T` height. Allowed backgrounds are white, `#F4F4F9`, uniform photographic areas with clear separation, or another color only after checking the complete asset at final size.

The available assets are transparent and polychromatic. There is no approved monochrome or inverse asset. Do not simulate one with CSS, filters, or recoloring. See [Identity Manual v2.1, section 2](docs/diseno/manual-identidad.md#2-sistema-de-logotipos).

**Implemented:** Header and Footer use the byte-equivalent official `TuHospedaje_Isologotipo.png` asset with automatic aspect ratio, `contain` fitting, and a `140px` width in the shared layout (`layout.css`); `Header` wraps it in a link to `/` (`alt="TuHospedaje — Inicio"`), while `Footer` renders a non-link `<span className="footer-brand">` (`alt="TuHospedaje"`). Both share `padding: 4px 8px` in CSS, which does not substitute for the manual's proportional `1x` clear-space rule; compliance with the rendered `1x` measurement remains pending visual verification.

### Color and contrast

| Brand role | Value | Intended use |
|---|---:|---|
| Primary orange | `#FF6B35` | Brand action and emphasis |
| Secondary petroleum | `#264653` | Structure, navigation, and text on light backgrounds |
| Accent water green | `#2A9D8F` | Selection and secondary emphasis |
| Light background | `#F4F4F9` | Main light background |
| Dark text | `#333333` | Primary text |

**AA combinations**

| Foreground / background | Ratio | Permitted use |
|---|---:|---|
| Petroleum / light background | `9.19:1` | Normal text |
| Dark text / light background | `11.52:1` | Normal text |
| Orange / dark text | `4.46:1` | Large text or essential graphics only |
| Orange / petroleum | `3.56:1` | Large text or essential graphics only |
| Petroleum / water green | `3.03:1` | Large text or essential graphics only |
| Water green / dark text | `3.80:1` | Large text or essential graphics only |

Do not use orange/water green (`1.17:1`), petroleum/dark text (`1.25:1`), orange/light background (`2.59:1`), or water green/light background (`3.03:1`) for normal text, essential information, or controls. Color must not be the only state signal.

External brand colors are allowed only for the identifiable icon or action of that external service. They are not TuHospedaje palette additions or product tokens. See [Identity Manual v2.1, section 3](docs/diseno/manual-identidad.md#3-paleta-cromática).

**Implementation:** the five brand values exist as global variables in `frontend/src/App.css`. The approved state-color extension (`--feedback-*`), typography scale (`--type-display-*`), and Admin surface tokens (`--content-muted`, `--accent-on-dark`, `--surface-on-dark-text`, replacing the remaining hardcoded hex values in `Admin.css` in PR #482) are defined in `:root`. Dark mode is **not supported**: residual variables were removed and there is no active dark palette.

#### Implemented primary-action tokens

These tokens exist in `frontend/src/App.css`. Preserve this accessible contract: primary brand orange does not mean every primary button must have an orange background.

| Token | Value | Role and contrast |
|---|---|---|
| `--action-primary-bg` | `var(--secondary)` (`#264653`) | CTA background; `9.19:1` with light text. |
| `--action-primary-fg` | `var(--bg)` (`#F4F4F9`) | CTA foreground. |
| `--action-primary-hover-bg` | `var(--text)` (`#333333`) | Hover/active background; `11.52:1` with light text. |
| `--action-primary-focus` | `var(--accent)` (`#2A9D8F`) | CTA focus indicator; `3.03:1` against petroleum and light page backgrounds, `3.80:1` against dark text. Recheck other adjacent surfaces. |
| `--action-primary-accent` | `var(--primary)` (`#FF6B35`) | Action accent (borders, highlights, focus offset accents); not normal text on a light background. |
| `--action-primary-disabled-bg` | `var(--bg)` (`#F4F4F9`) | Disabled outlined background. |
| `--action-primary-disabled-fg` | `var(--secondary)` (`#264653`) | Disabled foreground/border; `9.19:1`. |

Light `#F4F4F9` text on orange has `2.59:1` contrast; white text on orange has `2.84:1`. Neither meets normal-text AA.

#### Feedback colors — approved direction, defined in CSS

**Implemented in `App.css`:** the project owner approved these state-color families on 2026-11-01 (confirmation: “si apruebo”). They are the semantic extension in [manual v2.1, section 3.4](docs/diseno/manual-identidad.md#34-colores-semánticos-de-estado); the five principal brand colors remain unchanged. The `--feedback-*` tokens are defined in `:root` and are adopted incrementally across components.

| Semantic family | Background (`-bg`) | Text (`-text`) | Text/banner | Text/page `#F4F4F9` | Decorative border (`-border`) | Border/banner |
|---|---|---|---:|---:|---|---:|
| `--feedback-danger-*` | `#FEF2F2` | `#991B1B` | `7.60:1` | `7.58:1` | `#F87171` | `2.53:1` |
| `--feedback-success-*` | `#F0FDF4` | `#166534` | `6.81:1` | `6.50:1` | `#4ADE80` | `1.66:1` |
| `--feedback-warning-*` | `#FEFCE8` | `#854D0E` | `6.62:1` | `6.25:1` | `#FACC15` | `1.48:1` |

Ratios use relative sRGB luminance, rounded to two decimals. Text pairs pass `4.5:1`; the pale borders do not pass `3:1` against their banner backgrounds, the light page, or white. They may only be decorative when an independently accessible text/icon communicates the state. They must not identify an input, error, focus or selection as an essential graphic. Essential boundaries require a separately validated `3:1` pair; this extension does not define destructive-button states. State must never rely on color alone.

### Typography

Inter is the approved brand and product typeface. Authorized routine weights are `400`, `500`, `600`, and `700`. The manual defines minimum sizes, not mandatory maxima. Semantic token names exist in `frontend/src/App.css` (including Display, H1, H2, Body, Label, and Caption). Usage below describes roles, not adoption across every named view.

| Role | Token Size | Token Weight | Token Line Height | Value | Intended Usage |
|---|---|---|---|---|---|
| Display | `--type-display-size` | `--type-display-weight` | `--type-display-line-height` | `40px` / `700` / `1.10` | Hero banners and marketing landing headers. |
| H1 | `--type-h1-size` | `--type-h1-weight` | `--type-h1-line-height` | `32px` / `700` / `1.20` | Main view page titles (ProductDetail, Booking, Admin, Profile). |
| H2 | `--type-h2-size` | `--type-h2-weight` | `--type-h2-line-height` | `24px` / `600` / `1.25` | Section headers within views (features, reviews, policies, summary). |
| Body | `--type-body-size` | `--type-body-weight` | `--type-body-line-height` | `16px` / `400` / `1.50` | Default body text, descriptions, cards, long reading copy. |
| Label | `--type-label-size` | `--type-label-weight` | `--type-label-line-height` | `14px` / `500` / `1.40` | Form labels, input values, table headers, compact badges, chips. |
| Caption | `--type-caption-size` | `--type-caption-weight` | `--type-caption-line-height` | `12px` / `400` / `1.40` | Helper text, secondary timestamps, legal disclaimers, microcopy. |

The `16px` minimum for continuous reading is a brand rule (manual section 4), not a universal WCAG minimum font size. Use the authorized routine weights; legacy `300` weight needs reconciliation. The manual does not impose a blanket ban on italics. Consolidating local sizes into existing semantic roles is planned adoption work, not permission to resize every compact element mechanically. Any new token must be defined before use.

**Partially implemented:** `@fontsource-variable/inter` `5.3.0` supplies the product-managed variable font through the single `@fontsource-variable/inter/wght.css` import in `main.jsx`. CSS declares `"Inter Variable"`, `"Inter"`, and system fallbacks. There is no remote Google Fonts dependency, and Fontsource supplies `font-display: swap`. Global semantic tokens now define H1, H2, Body, Label, and Caption, with an explicit `16px`/`400`/`1.50` Body baseline. ProductDetail, BookingConfirmation, MyReservations, Favorites, Login, and Register use the approved page-title roles. Compact and legacy headings, labels, captions, cards, tables, filters, modals, and Admin remain intentionally outside this verified slice and still need consistency work.

### Photography

Use authentic, representative lodging images with credible light, balanced color, visible detail, and useful context such as rooms, access, views, and relevant services. Avoid excessive processing, misleading perspective, nonexistent elements, and unverifiable promises. Keep cover, gallery, and description coherent. Lodging-specific canonical identities remain authoritative for their own content. See [Identity Manual v2.1, section 5](docs/diseno/manual-identidad.md#5-fotografía).

### Iconography

Lucide is the approved interface direction. Use recognizable vector icons at `16`, `20`, or `24px`, maintain a consistent stroke within each hierarchy, align icons with text, and provide an accessible label when visible text is absent. Do not use emoji as structural iconography or mix filled and outline styles at the same level. External brand icons may retain their official colors only in their corresponding actions.

**Partially implemented:** Lucide is used in current interface work. ProductDetail desktop thumbnail controls now use decorative `20px` `ChevronUp`/`ChevronDown` icons, and GalleryModal close/navigation controls use decorative `24px` `X`/`ChevronLeft`/`ChevronRight` icons while retaining their existing named button semantics. Inline SVGs, text glyphs outside this gallery-control slice, Icons8 images, stars, and legacy icon mechanisms remain.

### Voice and tone

Product copy should be close, clear, simple, and trustworthy: use neutral Spanish, direct verbs, concrete information, and a next action when one exists. Errors should explain the known problem and recovery path. Avoid vague failures, artificial urgency, blame, and unsupported claims. This is a minimum operational translation; [Identity Manual v2.1, section 7](docs/diseno/manual-identidad.md#7-voz-y-tono) remains authoritative.

## Product conventions

These conventions are derived from the implemented product. They do not come from the identity manual.

### Foundations

| Status | Convention |
|---|---|
| **Partially implemented** | Spacing follows an observed rhythm near a `4px` base, but no complete scale exists. |
| **Implemented** | Recurrent radii are `6px`, `10px`, and `16px`; other local values remain exceptions. |
| **Implemented** | Recurrent shadows are small `0 1px 3px rgba(0,0,0,.08), 0 1px 2px rgba(0,0,0,.06)`, medium `0 4px 12px rgba(0,0,0,.10), 0 2px 4px rgba(0,0,0,.06)`, and large `0 8px 24px rgba(0,0,0,.12), 0 4px 8px rgba(0,0,0,.08)`. Additional shadows are exceptions. |
| **Implemented** | The recurrent transition is `200ms ease`; route loading waits `150ms` to avoid flashing. |
| **Partially implemented** | Reduced-motion coverage is incomplete. |
| **Implemented** | The shared page container is centered, full-width, and capped at `1440px`. |
| **Partially implemented** | Semantic tokens, z-index roles, gutters, fixed offsets, global selectors, and legacy CSS remain fragmented. |

### Responsive behavior

| Status | Width | Current role |
|---|---:|---|
| **Implemented** | `1024px` | Header/Home tablet adjustments and mobile/touch Admin block (`<= 1024px`) |
| **Implemented** | `960px` | Booking two-column to single-column stack (`BookingPage.css`) |
| **Implemented** | `900px` / `min-width: 901px` | Admin sidebar collapse, ProductDetail layout stack, and Booking desktop gallery aspect ratio |
| **Implemented** | `768px` | Primary responsive breakpoint; WhatsApp target changes from `56x56px` to `48x48px` and remains fixed |
| **Implemented** | `640px` | Footer narrow stack (`layout.css`) |
| **Implemented** | `480px` | Compact component adjustments (Home, ProductDetail, ShareModal, BookingConfirmation, datepicker) |
| **Implemented** | `390px` / `360px` / `320px` | Narrow mobile card density (`ProductCard.css`, `Home.css`) and `MyReservationsPage` card layout |

Mobile/touch Admin is **not supported by the official academic scope**: US #9 explicitly requires a non-responsive panel and an unavailable message on mobile (Sprint 1, pp. 25–26). The recorded touch-device check at `<=1024px` is an implementation convention, not a PDF-specified breakpoint. This exclusion is not unfinished guest-mobile work.

Guest-facing responsive behavior remains subject to the device criteria in the official stories. Source inspection on baseline `650b475` shows the WhatsApp action mounted in Footer's DOM but positioned fixed at every width (`frontend/src/components/WhatsAppButton/WhatsAppButton.css`). Earlier descriptions of normal mobile Footer flow were inaccurate. This source correction does not rerun historical browser checks or establish full US #34 acceptance.

### Components and behavior

| Status | Contract |
|---|---|
| **Implemented** | Local correction developed on baseline `8d8a722`: ProductDetail displays two months stacked at `<=768px` and side by side above `768px`. The mobile popup sits below the fixed Header, with bounded internal vertical scrolling, narrow gutters and no inline month margins, preserving seven `44x44px` day targets at `320px`. Mocked Chromium checks passed at `320`, `390`, `768`, `769`, and `1440px`; both months, navigation, second-month date selection, occupied-day blocking, keyboard close/reopen and containment were asserted. See the local evidence below; this is not a production or full-story acceptance claim. |
| **Implemented** | `/search` redirects to `/` (`App.jsx`); Home renders URL-driven search results via `useHomeSearchResults`, keeping controls available while category chips toggle active filters without losing loading, error, empty, pagination, or responsive behavior. |
| **Partially implemented** | One global Footer-mounted WhatsApp action is fixed at lower right on desktop and mobile; the target is `56x56px` above `768px` and `48x48px` at or below it. It preserves its URL and accessible name and is hidden when its environment value is absent. Source inspection is not a new viewport, provider-result or whole-story acceptance check; see reconciliation below. |
| **Implemented** | `ConfirmDialog` runs on the shared native `<dialog>` primitive (`ModalDialog` using `showModal()`, Safari/WebKit backdrop light-dismiss fallback, safe Cancel initial focus, pending-safe Escape/backdrop guards, and duplicate-confirm protection), and replaces `window.confirm` in `MyReservationsPage` (PR #484). |
| **Implemented** | `ShareModal` runs on the shared native `<dialog>` primitive (`ModalDialog`, PR #485) with instance-safe name and description, initial Close focus, return focus, native top-layer inertness, Escape and backdrop dismissal, a named `44px` close target, visible focus, and reduced-motion handling. Social actions preserve external identity through tinted borders and backgrounds while petroleum foregrounds provide at least `6.05:1` contrast across verified light-theme states. URLs, copy, image behavior, `target`, and `rel` are preserved. |
| **Implemented** | ShareModal desktop refinement and mobile presentation at `480x897px` are visually validated. The dialog remains inside the viewport, uses internal scrolling, preserves hierarchy and touch targets, and avoids horizontal overflow. |
| **Implemented** | `LodgingFormModal` runs on the shared native `<dialog>` primitive (`ModalDialog`, PR #485) with instance-safe dialog naming and description, deterministic initial focus, native top-layer inertness, opener-focus restoration after actual close, and safe Escape/backdrop guards. Meaningful scalar, category, feature, policy, and image changes route close requests through `ConfirmDialog`; cancel restores form focus and confirmed discard closes. Submit/upload pending guards prevent duplicate submit and unsafe close or discard. Focused component, `ImageUpload`, `ConfirmDialog`, and `AdminLodgings` regressions pass alongside frontend lint and build. |
| **Implemented** | `ProductCard` uses a declared `400x300` (`4:3`) image, omits `loading="lazy"` on above-the-fold cards with `fetchPriority="high"` on the first card while keeping `loading="lazy"` on remaining cards (PR #481), and adapts narrow-viewport density padding via `@media` rules (`768px`, `360px`). (`@container` sizing rules live in `LodgingGallery`, `ReviewsSection`, and `BookingPage` from PR #486.) |
| **Implemented** | Route chunk failures provide a manual page-reload recovery action. |
| **Implemented** | Primary CTAs use petroleum `#264653` with light `#F4F4F9` text (`9.19:1`), dark `#333333` hover/active surfaces with light text (`11.52:1`), and an outlined disabled state (`9.19:1`). Orange is reserved as an action accent (active borders, focus ring offsets, badges, highlights, rating stars, calendar selections), with artificial button bottom stripes removed to eliminate UI anti-patterns. The `3px` water-green focus indicator has `3.03:1` contrast against both the default CTA and adjacent light surface, and `3.80:1` against hover/active. Shared, authentication, booking, search, reservation, review, and Admin selectors use the semantic contract; focused contract and behavior tests, full frontend lint, and the production build pass. |
| **Implemented** | Home search uses an accessible petroleum/light action pair, Spanish-localized date pickers, and a Home-scoped calendar surface with keyboard-visible states and practical day/navigation targets. Login and registration reserve the fixed Header plus stable top and bottom spacing, use natural vertical flow, and keep the Footer after content on short viewports. |
| **Implemented** | `LodgingsTable` renders the Admin lodging table with an empty state, sortable `Id`/`Nombre` columns, edit/delete row actions, and a `Pagination` footer; `AdminLodgings.test.jsx` pins the row actions, header-click sorting, and paginated endpoints, and no focused component test exists. |
| **Implemented** | `SortableTh` is a keyboard-reachable header cell (`tabIndex` plus Enter) that declares `aria-sort` and a direction glyph; its sorting effect is pinned through `AdminLodgings.test.jsx` ("fetches and renders sorted server data when a sortable header is clicked"), and it has no focused component test. |
| **Implemented** | `IconPicker` opens a fixed-position portal popover with query filtering over the `ICON_MAP` keys, a `role="listbox"` selection grid, and Escape/outside-click/scroll closing; `AdminFeatures.test.jsx` pins the trigger-and-select flow and `IconPicker.test.jsx` pins filtering, selection, and Escape handling (PR #484). |
| **Partially implemented** | `Icons/Icon` maps a name to its `ICON_MAP` Lucide component and falls back to a text glyph for unknown names; it is exercised but not asserted by any focused or indirect test. |
| **Implemented** | `Header` renders the fixed navigation with the official isologotype, a hamburger-controlled menu with Escape, outside-click dismissal, and focus restoration to the hamburger trigger (PR #486), and auth-aware destinations (profile modal, favorites, reservations, admin links, logout) while publishing header-height clearance variables through a `ResizeObserver`; `Header.test.jsx` pins the auth-state destinations and menu behavior and `HeaderCsrf.test.jsx` pins the logout-failure message. |
| **Implemented** | `Footer` renders the isologotype, copyright, Facebook/Instagram links, and mounts the single fixed WhatsApp action; `Footer.test.jsx` pins the brand asset, destinations, and WhatsApp mounting. |
| **Implemented** | `Pagination` renders first/previous/next/last controls with a 1-indexed page indicator, disables out-of-range controls, and renders nothing for a single page; `Pagination.test.jsx` pins each of these behaviors. |
| **Implemented** | `UserProfileModal` runs on the shared native `<dialog>` primitive (`ModalDialog`, PR #485) with initial/return focus, native top-layer inertness, Escape and backdrop close, user details, and a guarded welcome-email resend with status feedback; `UserProfileModal.test.jsx` pins the resend flow and Escape/backdrop close, and `touchTargetsContract.test.js` pins its `44px` close target. |
| **Implemented** | `WelcomeEmailBanner` announces the welcome email through `role="status"` with `aria-live="polite"`, offers a guarded resend with scheduled/pending/cooldown/error feedback, and supports dismissal; `WelcomeEmailBanner.test.jsx` pins the resend states. |
| **Implemented** | `/booking/confirmation` (under `RequireAuth`) renders the reservation summary from router state and redirects to `/` with `replace` when the state is missing; `BookingConfirmation.test.jsx` pins the content, links, and redirect, `reservationPathContract.test.jsx` pins the replace navigation and surface tokens, and `landmarksSemantic.test.jsx` pins its single `main` landmark. |
| **Implemented** | `/unauthorized` shows a Spanish permission message with a link back home; `Unauthorized.test.jsx` pins the message and destination, `landmarksSemantic.test.jsx` pins its single `main` landmark, and `accountSharedAuditContract.test.jsx` pins the message text at source level. |
| **Implemented** | `/my-reservations` (under `RequireAuth`) lists the signed-in user's reservations with computed nights, status badges, guarded cancellation with inline errors, and an empty state; `MyReservationsPage.test.jsx` pins the list, cancellation, and empty-state flows, `typographyContract.test.js` pins its H1 tokens, and `designTokensContract.test.js` maps its status colors to feedback tokens. |

### Interaction and navigation: preservation rules and proposals

This section separates constraints to preserve from future behavior proposals. It does not authorize changes to routes, focus handlers or state management during visual cleanup.

| Area | Preserve / check | Proposal — not implemented or approved by this document |
|---|---|---|
| Header and layout | Preserve fixed-header clearance via `--site-scroll-clearance`, existing route destinations and the centered `1440px` container. Verify actual overlap and gutters per viewport. | Consolidate remaining local spacing without assuming the existing token subset is a complete scale. |
| Active navigation | Normal text needs `4.5:1`. Keep light text on petroleum (`9.19:1`); water-green text on petroleum is only `3.03:1` and fails for normal text. A water-green graphical underline can meet `3:1` there, but color alone cannot identify the current page. | Consistent current-route indication and `aria-current="page"` need a scoped navigation work unit and behavior tests. |
| Mobile menu and return paths | Preserve the current hamburger, destinations, Escape/outside-click dismissal, focus restoration to the hamburger trigger (PR #486), and tested history-based Back action. | Fallback return destinations need explicit scope and tests; do not silently replace `navigate(-1)` or add new booking navigation. |
| Focus and targets | Preserve the tested CTA focus contract; measure contrast against each adjacent surface rather than applying one green ring everywhere. The manual's product target is `44x44px`. Existing Home desktop calendar checks retain `36px` day dimensions; treat that as adoption debt, not a waiver. Verify actual hit areas before changing them. | Address uncovered focus/target gaps individually, including stable Home calendar focus restoration. |
| Loading and empty states | Preserve existing timing, retry actions, data and layout. The recorded `150ms` delay concerns route loading, not every transition. Use clear copy and an appropriate recovery path. | New skeletons, redirects or recovery actions require their own behavior scope. |
| Validation | Preserve named fields, existing error associations and live announcements; errors need visible text, not only color. Avoid duplicate announcements. Adopt `--feedback-*` tokens for alert messages and banners. | Complete missing associations and status announcements with focused tests, rather than adding `role="alert"` to every field mechanically. |
| Dialogs | Preserve naming, initial/return focus, focus containment, and component-specific Escape/overlay behavior. Pending, submit and upload guards take precedence over dismissal; dirty forms require the existing discard confirmation. Restore focus after actual close, not while a guarded close is refused. | Any uncovered dialog gap requires a bounded accessibility correction. |
| Responsive scope | Preserve public flows, existing breakpoints and the fixed WhatsApp action without occlusion. Preserve the Admin mobile blocking behavior; `1024px` is an implementation convention, not a PDF-mandated number. | Do not make Admin mobile-responsive or change functional scope in this pass. |

## Technical accessibility contract

These technical requirements extend the brand manual; its section 8 already specifies visible focus and the `44x44px` product interaction target. Product-wide adoption is incomplete:

- Keep visible labels and programmatic names, roles, states, and field-error relationships.
- Provide visible keyboard focus and keyboard operation for every control.
- Use at least a `44x44px` interaction area.
- Dialogs require semantics, label relationships, initial and return focus, focus containment, and defined Escape/overlay behavior that preserves pending-operation and unsaved-change guards.
- Announce introduced errors and status updates when needed.
- Respect `prefers-reduced-motion`; current product-wide coverage is partial.

Home search, ConfirmDialog, ShareModal, and LodgingFormModal have the local accessibility coverage recorded above. Product-wide focus, touch-target, error-association, and reduced-motion coverage remains partial.

### Contract test files

The repository enforces part of the recorded contracts through automated checks under `frontend/src/`. These tests parse CSS and source text directly with the helpers in `src/test/cssContractUtils.js`; they verify source conventions and computed contrast pairs, not rendered output or browser behavior.

| File | What it enforces |
|---|---|
| `designTokensContract.test.js` | Pins `UserProfileModal`, Admin form errors, and `MyReservationsPage` status colors to semantic and `--feedback-*` tokens instead of hardcoded hex values. |
| `adminSurfaceContract.test.js` | Keeps the Admin top bar on the light raised surface with petroleum AA text, allows horizontal content scrolling, and collapses the sidebar on narrow viewports. |
| `publicShellContract.test.js` | Pins the shared shell tokens, fixed header, scroll-clearance variables, layer z-index roles, and style load order across `App.css`, `layout.css`, and the entry files. |
| `reservationPathContract.test.jsx` | Keeps gallery, ProductDetail, Booking, confirmation, and reviews surfaces on semantic tokens, with mobile card containment and page titles below the fixed header. |
| `typographyContract.test.js` | Pins the semantic H1/H2/Body/Label/Caption scale and the explicit Body baseline in `App.css`, then applies the H1/H2 tokens to the verified page titles. |
| `touchTargetsContract.test.js` | Enforces `44x44px` targets for cancel/confirm, pagination, and modal-close controls and forbids duplicate `.btn-cancel` definitions outside `App.css`. |
| `landmarksSemantic.test.jsx` | Asserts Login, Register, NotFound, Unauthorized, BookingConfirmation, and the Admin desktop shell render exactly one `main` landmark (Admin also one `aside` navigation). |
| `visualIntegrationPolish.test.js` | Pins the Home search action states, Home-scoped calendar states and targets, weekday/month/city visuals, and fixed-header spacing on the authentication pages. |
| `accountSharedAuditContract.test.jsx` | Keeps auth, favorites, and reservation surfaces on scoped semantic tokens with contrast-safe links and errors, pins the shared empty-state border, and gives the password visibility toggle a `44px` target. |
| `primaryActionContrast.test.js` | Pins the `--action-primary-*` token values and verifies `>= 4.5:1` text contrast (and `>= 3:1` focus contrast) for primary actions, header links, and Admin table actions. |

## Known brand deviations

- [ ] **Mixed legacy iconography:** Lucide coexists with inline SVG, Icons8 images, text glyphs, stars, and legacy mechanisms.

## Official requirements reconciliation

This section preserves the original requirement comparison and identifies later bounded local corrections separately. It does not change prior SHA-bound evidence or whole-story dispositions.

| Story and original source | Requirement | Documented convention / acceptance boundary |
|---|---|---|
| #9, Sprint 1 pp. 25–26 | Admin must not be responsive; mobile access displays an unavailable message. | Intentional scope exclusion, not technical debt. Exact detection/breakpoint remains an implementation choice. |
| #22, Sprint 3 pp. 3–4 | Search includes a double calendar for date-range selection. | A bounded local Home correction now has mocked two-month checks at five widths; see the scoped evidence below. This does not change the historical whole-story disposition or prove live-backend acceptance. |
| #23, Sprint 3 pp. 5–6 | ProductDetail shows a double availability calendar; no mobile exception is stated. | The former one-month mobile convention differed. A local CSS correction passes mocked two-month layout checks at five widths; see local evidence below. Historical story dispositions retain their original SHAs and limits. |
| #34, Sprint 4 pp. 12–13 | WhatsApp action is lower-right, with consistent/effective placement across resolutions and mobile/tablet compatibility. | Current CSS keeps the Footer-mounted action fixed on mobile too; earlier normal-flow wording is corrected above without changing historical acceptance evidence. Recheck placement per viewport and do not infer provider-result handling or delivery from a handoff link. |

Other exact criteria remain in the matrix, including Home's maximum ten random products in a two-column/five-row grid (#4) and the five-image gallery's desktop 50/50 split with a right-side 2×2 grid (#6). This design-system summary does not relax those requirements or assert their current compliance.

### Local ProductDetail double-calendar evidence

The correction was developed on baseline `8d8a72280a544d8a41be333ff542f3c1dad6ef7e`. Only ProductDetail calendar CSS and its tests change; Home (#22), WhatsApp (#34), date/availability logic and backend remain outside this fix.

- RED: job-156 failed at `320px`, expecting two visible months and receiving one.
- Job-157 failed because the new browser test expected two navigation buttons at the minimum month. After an authorized test correction, job-158 passed all five Chromium widths in `e2e/tests/mobile-product-detail.spec.js`: the initial month permits Next, the following month permits Previous, and both displayed months return together. The same run then reported `62/63` unit tests because a legacy CSS assertion still required hiding month two.
- After authorization to update that CSS assertion, job-159 passed `ProductDetail.test.jsx` (`63/63`), the full frontend suite (`66` files, `699/699`) and the changed unit file's format check. The CSS and browser test were not changed or rerun in that step.
- The isolated local runner/config under ignored `e2e/.run-local-persistent/calendar-*` disable dotenv/config loading and use API fixtures with a fixed clock. No real login, backend request, reservation or secret read occurs. These host-local artifacts are not committed evidence or independent backups.
- A later E2E-only typing adjustment added explicit null/undefined guards and a `string[]` annotation without changing fixtures or assertions. JavaScript syntax and diff checks passed. Removing those seven added lines reconstructs the browser-tested E2E blob; CSS and unit-test blobs stayed unchanged. Playwright/Vitest were not rerun after this typing adjustment. The LSP returned zero diagnostics but could not confirm clean on its push-only server, so no diagnostic-clean claim is made.
- Six `!important` diagnostics for retained/moved CSS declarations remain open. Full lint/build, other browsers, short-height/landscape cases and live-backend integration were not verified by this change.

### Local Home double-calendar evidence

The Home correction was developed on `6f653dee7b589d0afb1149127a2d3971c1993cfa`. Both existing Check-in/Check-out fields request two months. Home-only CSS stacks them through `768px` and keeps them side by side above that breakpoint. A local DatePicker middleware clamps the floating popup horizontally using fixed viewport coordinates; no dependency was added. Search validation, date serialization and pagination handlers are unchanged. ProductDetail, WhatsApp, backend and production authentication are outside this correction.

- RED: job-161 failed at `320px` because the real DatePicker rendered one month instead of two.
- Job-162 passed nine existing E2E tests and failed five new cases: checkout popup containment at `769px` and a new focus-return expectation at the other four widths. After separately authorized positioning, keyboard-path and mock-cookie adjustments, job-163 passed ten cases but still failed focus return at four widths. The comparison in job-164 is described below; no failed attempt is treated as acceptance evidence.
- After explicit approval to separate stable focus restoration, job-165 passed all fourteen Chromium E2E tests: five new widths (`320`, `390`, `768`, `769`, `1440px`) and nine existing Home regressions. It also passed `Home.test.jsx` (`39/39`). The scoped test keeps keyboard/day-focus, reopening and Escape-close checks, but makes no stable focus-return claim.
- Both date fields are checked for two visible months and the expected arrangement, contained popup/controls, navigation of both months, and touch-sized mobile day controls. A synthetic `10–13 January 2027` stay is submitted with Bariloche and preserved when moving to search page two; overflow, unexpected API requests and writes are checked. Existing mocked regressions cover city keyboard/touch selection, city search, calendars and retry controls.
- The ignored `e2e/.run-local-persistent/home-calendar-*` runner/config disable dotenv/config loading, use a fixed `1 December 2026` browser clock and intercept API responses. A synthetic CSRF cookie completes the mock contract; production CSRF validation is untouched. External requests and writes are blocked. No real login, backend request or reservation occurs. These host-local artifacts are not committed evidence or independent backups.
- Job-166 passed the full frontend suite (`66` files, `700/700` tests). At the close of that original correction, no application or test files had changed after job-165; its final results were read from the completed logs without rerunning tests. The later mock-only follow-up is recorded separately below. Active diagnostics returned 36 warnings (29 inferred TypeScript warnings in the existing mobile E2E file, six retained/moved CSS `!important` declarations and one existing nested ternary), with two inconclusive paths; no diagnostic-clean claim is made. Full lint/build, other browsers, short-height/landscape, zoom and live-backend integration were not verified. This bounded local result does not approve all of US #22 or establish deployment.

### Home E2E follow-up: relative and absolute API origins

The published `080ab26c660947b1ce43978f3bb3a182132dfa47` CI run [40348217128](https://github.com/GinoL221/TuHospedaje/actions/runs/40348217128) failed in desktop Chromium and Firefox; frontend, backend and mobile Chromium passed, and the containers job was skipped. The retained Firefox and Chromium reports each identify the same five failures in `home-double-calendar.spec.js`, at `320`, `390`, `768`, `769` and `1440px`: after calendar selection, search showed `No pudimos realizar la búsqueda` instead of `Calendar result 1` at the published test's line 173. Each report records 76 cases: 70 expected, five unexpected, one skipped and zero flaky. After an earlier HTTP 503, a separately authorized download obtained the Chromium report and confirmed these cases; no additional unexpected cases appear in either report.

- **Cause:** CI serves the frontend at `http://localhost:5173` and configures `VITE_API_URL=http://localhost:8080/api`. The fixture rejected a different origin before matching API paths. The original isolated runner used relative `/api`, so it did not cover that port difference.
- **RED:** job-180 reproduced the same search failure at `320px` using an absolute fake API at `http://127.0.0.1:5199/api`, without starting or proxying a backend.
- **Bounded fix:** only the E2E mock changes. API paths receive synthetic responses before the non-API resource-origin policy. Writes are still rejected first; unknown API paths and external non-API resources remain blocked. A public browser-fetch regression checks all three rejections and confirms a rejected write creates no search-fixture record. Production code, authentication, dependencies and CI configuration are unchanged.
- **GREEN:** job-181 passed `12/12` cases with the absolute API, then `12/12` with relative `/api`, with zero retries. Each mode covers the five existing widths (`320`, `390`, `768`, `769`, `1440px`) plus the guard regression in both Chromium and Firefox. Calendar selection, search and pagination complete with synthetic data in both modes.
- **Local harness:** the ignored `e2e/.run-local-persistent/home-api-origin-run.cjs` accepts `relative` or `absolute` (and `--help`), uses its companion config, disables dotenv/config loading and blocks service workers. These are host-local diagnostic artifacts, not published evidence or independent backups. No real backend, login or reservation is involved.
- **Limits:** these 24 local cases do not change the failed published CI result, establish a successful new CI run or prove image publication/deployment. CI was not rerun during this local validation; publication remains a separate delivery decision. Frontend unit tests, full application suites and unrelated E2E files were not rerun because application code is unchanged. The separate stable-focus issue remains unresolved.

### Home calendar focus follow-up

A separate mocked comparison (job-164) served the original Home JSX/CSS from `6f653dee7b589d0afb1149127a2d3971c1993cfa` and the pending Home correction without changing application files. At both `320px` and `1440px`, Escape from the focused calendar day briefly focused Check-in and then left focus on `body` in both versions. The two baseline assertions caught that transient focus and passed; the current assertions missed it and failed. All four final DOM snapshots showed `body`, so these passing assertions do not prove stable focus restoration or establish a regression exclusive to the double-calendar change.

With explicit human approval, only the new E2E assertion requiring focus to return to Check-in was removed from the calendar correction. The checks for focused keyboard navigation, popup reopening and Escape closing remain. Stable focus restoration is unresolved and requires a separate correction; no production focus handler or authentication code was changed to satisfy that assertion. The ignored comparison runner/result under `e2e/.run-local-persistent/home-focus-compare*` are host-local artifacts, not independent backups or published evidence.

## Other technical debt

- [ ] Restore stable input focus after Escape closes a Home datepicker; loss of focus was observed in both the baseline and pending correction above.
- [ ] Raw colors, shadows, spacing, radii, dimensions, fixed offsets, and breakpoints remain hardcoded or fragmented.
- [ ] `--bg` is overloaded across backgrounds, surfaces, and states; danger and layer tokens are incomplete.
- [ ] Global selectors and legacy CSS can collide across features.
- [ ] Focus-visible, touch-target, semantic error association, and reduced-motion coverage remain incomplete.
- [ ] Dark mode is not supported.

## Adoption path

- [x] Consolidate search results into Home (`useHomeSearchResults`, `/search` redirecting to `/`) with responsive breakpoints and category chips.
- [x] Preserve the recorded WhatsApp/Footer behavior checks as historical evidence; official US #34 placement/provider acceptance remains subject to the reconciliation above.
- [x] Preserve ConfirmDialog accessibility behavior.
- [x] Preserve ShareModal accessibility behavior.
- [x] Preserve the verified identity work unit: local Inter Variable loading and official Header/Footer isologotype usage. Its focused 25 tests, lint, and build passed.
- [x] Preserve the visually validated ShareModal desktop and `480x897px` mobile presentation.
- [x] Preserve LodgingFormModal accessibility and unsaved-change coordination with ConfirmDialog.
- [x] Apply the accessible primary CTA contract while preserving orange as the action accent.
- [x] Establish semantic H1, H2, Body, Label, and Caption tokens; apply the Body baseline and verified page-title slice without changing compact UI typography.
- [x] Replace ProductDetail desktop thumbnail and GalleryModal structural text glyphs with named Lucide controls while preserving gallery behavior and accessible names.
- [x] Prioritize above-the-fold LCP images and explicit image dimensions (`LodgingGallery`, `ProductCard`, `Home`, `Header`, `Footer`, PR #481), replace remaining hardcoded `Admin.css` colors with tokens, and make Admin table wrappers keyboard-scrollable with sticky headers (PR #482).
- [x] Add form autofill hints, full ARIA error association, `<search>` landmarks, and ref-based error focus across auth, booking, search, and Admin forms (PR #483).
- [x] Consolidate all modals (`ConfirmDialog`, Admin inline modals, `ShareModal`, `GalleryModal`, `UserProfileModal`, `LodgingFormModal`) onto the shared native `<dialog>` primitive (`ModalDialog`, PRs #484–#485), adopt `@container` rules in embedded components, and add Escape/outside-click/focus-return handling to the `Header` mobile menu (PR #486).
- [ ] Apply the manual typography scale consistently across compact and legacy headings, labels, captions, cards, tables, filters, modals, and Admin.
- [ ] Consolidate semantic tokens and component states incrementally; do not introduce another palette or infer brand rules from existing exceptions.
