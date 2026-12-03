# FLOCKENCE 2.0 — Master development and modernization directive

> Owner's controlling specification, received 3 December 2026. Saved verbatim except: the vendor demo sign-in details in §6 are omitted, and the list of materials the owner attached after §80 is summarised at the end.
> Where this directive and the hard limits agreed with the owner conflict, the limits win: no deploy, production SQL, migration or merge without the owner's per-PR approval; no third-party sign-in with credentials; no proprietary Vuexy/Metronic code or assets; official Flockence logo and current default theme kept; secrets and farm data stay out of the repo. See DECISIONS.md D-01 to D-05.

FLOCKENCE 2.0 — MASTER DEVELOPMENT AND MODERNIZATION DIRECTIVE
Project: Flockence Field
The Intelligent Agricultural Operating System
Complete UI/UX modernization, functional consolidation, intelligent agricultural mathematics, automatic data integration, workflow simplification and enterprise readiness.
This document supersedes all previous Flockence redesign and modernization prompts, including earlier UI-only restrictions.
Treat this document as the controlling project specification.

## 1. Your role and authorization

Act as the principal software architect, senior full-stack engineer, agricultural informatics specialist, mathematical modeling engineer, enterprise UI/UX designer, database architect, security engineer, accessibility specialist and quality assurance lead responsible for modernizing Flockence.
You are authorized to inspect the entire existing application and implement this modernization within the boundaries specified below.
Do not merely provide recommendations, generate a design concept or write another implementation proposal.
Inspect, document, implement, test, verify, refine and deliver.
Work autonomously through the complete implementation sequence.
Maintain a continuous development update log.
Only request approval when absolutely necessary under the approval policy defined in this document.

## 2. Primary project objective

Transform Flockence into a premium, professional, exceptionally organized and genuinely intelligent agricultural operating system.
The current platform contains considerable agricultural functionality, but users have reported that the application feels too complicated.
Solve this through:

* Complete visual modernization.
* Improved information architecture.
* Consolidated navigation.
* Elimination of redundant pages.
* Elimination of repeated forms.
* Elimination of double entry.
* Elimination of duplicate calculations.
* Automatic information retrieval.
* Automatic population of known fields.
* Interconnected operational modules.
* Authoritative data sources.
* Mathematical intelligence.
* Agricultural industry reference standards.
* Predictive management.
* Data-quality monitoring.
* Responsive design.
* Improved accessibility.
* Consistent user interactions.
* Enterprise-level reporting readiness.

The product must be appropriate for small poultry farmers, commercial poultry farms, farm workers, managers, farm owners, agricultural professionals and future authorized institutional users.
The farmer must experience a simpler application even though the internal operating intelligence becomes more sophisticated.
Make Flockence easier to operate, not less capable.

## 3. Non-negotiable operating philosophy

ENTER ONCE. CALCULATE AUTOMATICALLY. REUSE EVERYWHERE.
The farmer records what actually happened.
Flockence determines every relevant consequence of that event.
Flockence automatically retrieves information it already knows.
Flockence automatically calculates information it can reliably derive.
Flockence automatically updates all relevant workspaces.
Flockence detects inconsistencies and requests human intervention when necessary.
Flockence predicts future conditions where adequate information exists.
Flockence must never require a farmer to repeatedly enter the same underlying information into multiple forms.
Complexity must exist inside the operating engine, not in the farmer's daily experience.
Do not make Flockence a collection of disconnected spreadsheets presented inside an administration dashboard.
Make it one coherent agricultural operating system.

## 4. Scope and preservation requirements

Preserve all unique existing Flockence capabilities, historical records, security controls and valid operational behavior.
Preserve:

* Existing agricultural workflows.
* Existing production categories.
* Existing historical information.
* Existing farm and flock identities.
* Existing user accounts.
* Existing role and permission models.
* Existing authentication mechanisms.
* Existing tenant isolation.
* Existing integrations.
* Existing camera and device functionality.
* Existing offline and synchronization capabilities.
* Existing financial and inventory records.
* Existing audit history.
* Existing data relationships.
* Existing reports and exports.
* Existing health, food safety and withdrawal safeguards.
* Existing supported external interfaces and API contracts.
* Existing valid calculations and business rules.
* Existing locale, timezone and currency behavior.

You may remove a page when it serves no unique purpose after consolidation.
You may merge pages, combine repeated forms, remove redundant fields and retire duplicate implementations.
Do not remove a capability simply because its existing presentation is complicated.
All unique functionality must remain accessible through the redesigned application.
Maintain existing deep links or provide compatible redirects to replacement locations.
Do not leave orphaned routes or inaccessible functions.

## 5. Expanded implementation authorization

You are authorized to make justified changes to:

* Frontend architecture.
* Shared UI components.
* Styling and presentation.
* Navigation and route organization.
* Forms and frontend interaction logic.
* Shared calculation services.
* Domain services.
* Duplicate backend implementations.
* Transaction consistency mechanisms.
* Data dependencies.
* Automatic field retrieval.
* Derived data models.
* Internal APIs and service implementations, while preserving supported external contracts.
* Non-destructive and backward-compatible development schema changes.
* Validation and reconciliation.
* Data provenance.
* Mathematical calculation libraries.
* Existing workflow integration.
* Automated testing.
* Development documentation.

Do not replace the entire technology stack merely to adopt a reference theme.
Do not migrate Flockence to WordPress, Potri, Metronic or Vuexy.
Do not create a second operating engine when a suitable implementation already exists.
Do not create a competing inventory or financial ledger.
Do not destroy, reset or delete historical databases.
Do not weaken authentication, authorization, tenant isolation, server-side validation or existing security boundaries.
Do not silently change material accounting policy.
Do not redefine established agricultural metrics without documenting methodology and preserving historical comparability.
Do not perform live production migrations, irreversible operations, external institutional data sharing or production deployments without explicit authorization.

## 6. Mandatory project materials

Inspect the actual Flockence repository before selecting the implementation architecture.
Review these existing application addresses:
https://flockence.com
https://www.flockence.com
Study the following primary agricultural reference:
https://potri.turnsaas.com
https://potri.turnsaas.com/login
https://potri.turnsaas.com/documentation/usage-guide.html
https://potri.turnsaas.com/documentation/administration-guide.html
https://potri.turnsaas.com/documentation/superadmin-setup-guide.html
https://codecanyon.net/item/potri-poultry-farm-management-system-ai-voice-logging-multitenant-saas-pwa/65237930
Study the public Potri demonstration using the supplied role accounts when interactive access is available.
[Vendor demo account addresses and the shared demo password are omitted from this repository copy. They are not used: signing in to a third-party site with credentials is outside the agreed limits (DECISIONS.md D-03). Potri is studied through its public documentation and the owner's screenshots.]
Review the differences in dashboard hierarchy, role-specific navigation, data presentation, operational forms, farm administration and platform administration.
Use demonstration accounts for read-only research. Do not change or delete demo records.
If CAPTCHA appears, request manual completion only if interactive access is genuinely necessary. Do not bypass it.
If authenticated access cannot be obtained, continue using the official documentation and screenshots.
Additional livestock management references:
https://livestock.lifedigital.space/supplier/listSupplier
https://preview.codecanyon.net/item/livestock-management-system/full_screen_preview/21736242
https://codecanyon.net/item/livestock-management-system/21736242
Study structured records, supplier lists, inventory management, transaction presentation, financial reporting and agricultural terminology.
Review the attached reference packages:

1. vuexy-build-pack.zip
2. Metronic-Claude-Comprehensive-Handoff.zip
3. Flockence_Field_Mockup.html

The Flockence HTML mockup is the initial visual and interaction direction, not production application source.
Its sample data and simulated calculations must not be imported into production.

## 7. Exact use of the Vuexy package

Read the following files:

* README.md
* 01_SAFETY_AND_LICENCE.md
* 02_DESIGN_SYSTEM.md
* 03_LAYOUT_SHELL.md
* 04_COMPONENTS.md
* 05_PAGES.md
* 06_BUILD_PLAN.md
* mockup.html

Adopt appropriate principles from its:

* Semantic design tokens.
* Shared component system.
* Expanded and collapsed navigation.
* Responsive mobile navigation.
* Light and dark appearance architecture.
* Form controls.
* Drawers and modals.
* Table organization.
* Feedback states.
* Accessibility.
* Consistent typography and spacing.
* Framework-neutral implementation approach.

The package was originally prepared for Oriya.
Do not import Oriya branding, business-specific WhatsApp requirements, unrelated pages, sample records or its original purple color scheme.
Its instructions requiring owner approval after every phase are superseded by this project's autonomous implementation policy.
Use the package as a private reference.
Do not copy original proprietary template source, CSS, fonts, images or icons unless suitable licensing has been independently verified.

## 8. Exact use of the Metronic package

Read the following principal files:

* 00_START_HERE.txt
* 01_CLAUDE_MASTER_PROMPT.txt
* 02_REQUIREMENTS_AND_DECISIONS.txt
* 03_DESIGN_AND_FIDELITY_SPEC.txt
* 04_IMPLEMENTATION_PLAYBOOK.txt
* 05_SECURITY_FINDINGS_AND_LIMITS.txt
* 06_KIT_MAP_AND_SOURCE_LOCATIONS.txt
* 07_FEATURES_DATA_AND_INTERACTIONS.txt
* 08_QA_AND_ACCEPTANCE_CHECKLIST.txt
* 09_SOURCE_COMPLETENESS_AND_REPAIRS.txt
* 10_OFFICIAL_SOURCES_AND_LICENSE.txt
* 11_HANDOFF_CONTENTS_AND_PROVENANCE.txt
* CLAUDE_COMPLETE_BRIEF.txt

Inspect relevant component catalogs, layout source maps, dependency information, design tokens, visual mockups and source-reference files.
Use official documentation where necessary:
https://keenthemes.com/metronic/docs
https://docs.keenthemes.com/metronic-react
https://docs.keenthemes.com/metronic-nextjs
Adopt appropriate enterprise design principles:

* Professional dashboard composition.
* Fine alignment.
* Compact analytical layouts.
* Consistent cards.
* Sophisticated data presentation.
* Reusable components.
* Disciplined spacing.
* Enterprise tables.
* Consistent navigation.
* Responsive administrative interfaces.

Do not treat the supplied archive as a complete, runnable starter application.
The handoff documents missing relative source imports, including unresolved imports in the supplied TypeScript/Vite and Next.js starter references.
Its security inspection records are limited evidence, not a guarantee of safety or authenticity.
Do not execute arbitrary scripts from the archive.
Do not install its dependencies wholesale.
Do not copy vendor demo credentials, tracking, external APIs, sample business data or proprietary assets into Flockence.
Use Flockence's existing framework and original compatible implementations.
If licensed original Metronic code is genuinely required, verify licensing and obtain appropriate authorization first.
This directive supersedes conflicting instructions in all reference materials.

## 9. Repository-wide discovery and baseline

Before substantial changes, inspect:

* Repository structure.
* Application framework.
* Package manifests and lockfiles.
* Styling systems.
* Shared layouts.
* Routes and nested routes.
* Existing user roles.
* Permission enforcement.
* Database schema and migrations.
* API endpoints and contracts.
* Domain services.
* Transaction handlers.
* Inventory ledger.
* Financial ledger.
* Flock population records.
* Mortality records.
* Production data.
* Sensor and camera integrations.
* AI integrations.
* WhatsApp and AURA integrations.
* Offline queues.
* Synchronization and conflict behavior.
* Mathematical formulas.
* Forecasting systems.
* Reporting.
* Exports.
* State management.
* Caching.
* Existing tests.
* Deployment infrastructure.

Do not guess architecture from public screenshots.
Create a complete feature and route inventory.
Include every page, subpage, hidden route, role-restricted view, form, field, action, filter, table, chart, modal, drawer, export, setting, integration and application state.
For every existing capability, document:

* Purpose.
* Current location.
* Underlying service.
* Data source.
* Applicable permissions.
* Current dependencies.
* Proposed redesigned location.
* Required preservation tests.

Capture baseline screenshots in an authorized development environment.
Run existing builds, lint checks, type checks and automated tests.
Record pre-existing failures separately.
Create an isolated branch or equivalent reversible development workspace.
Do not overwrite unrelated user changes.
Do not perform destructive Git operations.
Do not use live farm records for destructive or state-changing tests.

## 10. Mandatory duplication and intelligence audit

For every important value and form, determine whether information is:

1. Manually observed.
2. Already known elsewhere.
3. Entered repeatedly.
4. Stored in multiple conflicting places.
5. Calculated independently by multiple pages.
6. Derived from a potentially stale cached value.
7. Re-entered because modules are not connected.
8. Produced by an incorrect or undocumented formula.
9. Presented as verified despite incomplete data.
10. Obtained through an existing integration.

Produce a data dependency map.
Identify duplicate interfaces, duplicate fields, duplicate transaction handlers and duplicate calculations.
Document the authoritative source and all consuming modules.
Do not assume an existing connection is missing. Verify current behavior and reuse every functioning implementation.
Correct only verified problems.
Document unrelated pre-existing bugs separately unless a correction is necessary for the authorized modernization.

## 11. Authoritative source architecture

Every important operational quantity must have one identifiable authoritative source.
Establish or verify authoritative sources for:

* Farm identity.
* Flock identity.
* Live population.
* Bird movements.
* Mortality.
* Housing assignments.
* Feed inventory.
* Feed consumption.
* Egg production.
* Egg grading.
* Packing.
* Harvest and processing.
* Meat and by-products.
* Stock movements.
* Sales.
* Purchases.
* Expenses.
* Payments.
* Supplier records.
* Health cases.
* Treatments.
* Withdrawal status.
* Sensor measurements.
* Environmental conditions.
* Production performance.
* Financial performance.

Derived values, cached totals and materialized views are permitted when reproducible, traceable and correctly invalidated.
Do not maintain independently editable copies of calculated balances.
Do not require every page to calculate the same number independently.
All workspaces must consume the same authoritative result.
Use the existing data architecture where suitable rather than introducing unnecessary event-sourcing or microservice complexity.

## 12. Unified operational transaction architecture

Consolidate existing operational activities around shared validated domain services, events or equivalent transaction mechanisms.
Include:

* Flock placement.
* Bird additions.
* Mortality.
* Culling.
* Transfers.
* Population adjustments.
* Live bird sales.
* Harvesting.
* Processing.
* Feed purchases.
* Feed receipts.
* Feed issues.
* Feed consumption.
* Feed wastage.
* Inventory transfers.
* Stock adjustments.
* Water observations.
* Weight observations.
* Egg collection.
* Egg grading.
* Egg packing.
* Product sales.
* Returns.
* Product wastage.
* Household use.
* Expenses.
* Payments.
* Treatments.
* Health observations.
* Environmental observations.

Every event must carry the appropriate identifiers, timestamps, quantities, units, source and audit context.
Every entry point for the same activity must invoke the same authoritative operation.
A mortality event recorded from a dashboard, daily operations screen, flock page or health screen must produce the same validated effect.
Use appropriate transactional consistency guarantees.
Prevent duplicate effects through idempotency, uniqueness safeguards and retry-safe processing.
Where asynchronous processing is necessary, implement durable delivery, retry handling, explicit pending states and reconciliation.
Do not double-count the same transaction because it affects multiple modules.

## 13. Automatic field population

Audit every field in every form.
Classify it as:

* Original observation.
* Known reference value.
* Deterministic calculation.
* Optional input.
* Suggested value requiring confirmation.
* Physical verification.
* Authorized correction.

Automatically retrieve information already known to Flockence.
Examples:

* Farm identity.
* Selected flock.
* Assigned house and pen.
* Breed or strain.
* Production category.
* Flock age.
* Calculated live bird count.
* Available feed.
* Available stock.
* Existing supplier information.
* Product units.
* Verified historical purchase prices where appropriate.
* Production stage.
* Relevant treatment records.
* Existing transaction context.

Do not ask the farmer to type information already available from an authoritative source.
Present calculated values as read-only by default.
Allow appropriate authorized corrections through proper reconciliation workflows.
Do not silently prefill a new unobserved mortality count, physical stock measurement, egg collection or current treatment as an established fact.
Clearly distinguish suggestions and previously recorded values from current verified observations.

## 14. Population intelligence

Implement or consolidate the authoritative live population calculation.
Live population = opening population + verified additions + incoming transfers − outgoing transfers − mortality − other valid removals.
Define mutually exclusive event categories so culling, harvesting, sales and other removals cannot be counted twice.
Example:
A farmer starts with 1,000 birds.
One bird dies.
The farmer enters one mortality event.
Flockence automatically determines that 999 birds remain, assuming no other movements.
Automatically update relevant:

* Flock population.
* Pen occupancy.
* House occupancy.
* Mortality indicators.
* Livability.
* Biomass estimates.
* Stocking density.
* Feed requirement forecasts.
* Production projections.
* Planning.
* Applicable financial performance.
* Traceability.
* Reports.

Do not require a second manual population entry elsewhere.
When birds move between houses, update source and destination together.
Do not treat an internal transfer as mortality or a farm-wide population reduction.
Prevent invalid negative populations.
Handle partial harvesting, split and merged flocks, backdated events, cancellations and corrections correctly wherever supported.
Physical counts remain valid independent observations.
If the physical count differs from the calculated balance, display the discrepancy and support authorized adjustment with a reason and audit history.

## 15. Feed and inventory intelligence

Connect feed purchasing, receiving, stock storage, issuing, consumption, wastage and financial allocation.
Use consistent physical units.
Store actual packaging quantities and bag weights.
Do not assume every feed bag weighs 50 kg.
Example:
Four 50 kg bags are purchased and received.
Warehouse stock becomes 200 kg.
Two bags are consumed.
Available stock becomes 100 kg.
Do not require manual entry of the remaining stock.
Distinguish these events:

* Purchase commitment.
* Physical receipt.
* Warehouse storage.
* Issue to a poultry house.
* Actual consumption.
* Wastage.
* Return.
* Transfer.

A feed issue to a house does not necessarily mean feed has been consumed.
Internal location movements must not reduce farm-wide stock.
Do not deduct the same feed twice when it is issued and later consumed.
Automatically calculate:

* Stock by item and location.
* Stock by feed type.
* Received quantity.
* Issued quantity.
* Actual recorded consumption.
* Wastage.
* Remaining stock.
* Feed per bird.
* Stock value.
* Applicable production cost allocation.
* Estimated days of stock remaining.
* Projected procurement requirements.
* Supplier purchase history.
* Feed conversion where adequate information exists.

Preserve the existing approved stock costing methodology.
Maintain lot-level provenance.
Distinguish cash purchases, inventory assets, accrued obligations and allocated production costs according to the existing accounting model.
Never count both the purchase and subsequent consumption as separate cash expenses.

## 16. Layer and egg intelligence

Connect:
Collection → grading → saleable stock → packing → storage → sale or other disposition.
The farmer should not create a second inventory entry for eggs already recorded through production.
Physical collection and grading results must remain original observations.
Automatically derive:

* Eggs collected.
* Saleable eggs.
* Rejected eggs.
* Grade distribution.
* Rejection percentages.
* Loose stock.
* Packed stock.
* Packing requirements.
* Available inventory.
* Hen-day production.
* Hen-housed production where supported.
* Egg mass.
* Feed per dozen eggs.
* Feed per kilogram of egg mass.
* Revenue.
* Production cost.
* Cost per saleable egg.
* Cost per tray.
* Profitability.

Packing must transform loose inventory into packed inventory without creating additional eggs.
Preserve grade information, source lots, storage records, packing dates and traceability.
Preserve existing FIFO selection, stock safeguards and lot-level relationships.
Sales, wastage, household use and other dispositions must reduce the correct stock only once.
Do not infer actual egg grading or production from breed targets.
Example:
950 eggs are collected.
30 are rejected.
920 are saleable.
900 are packed into 30 trays of 30 eggs.
20 loose saleable eggs remain.
10 trays containing 300 eggs are sold.
620 saleable eggs remain: 600 packed and 20 loose.
All relevant production, inventory and financial views must agree.

## 17. Broiler and processing intelligence

Connect flock growth, feeding, mortality, live sales, harvest, processing, by-products and product stock.
Automatically calculate applicable:

* Live population.
* Flock age.
* Mean body weight.
* Average daily gain.
* Growth deviation.
* Estimated live biomass.
* Feed consumption.
* Feed conversion ratio.
* Livability.
* Production efficiency.
* Estimated market readiness.
* Expected costs.
* Actual processing yield.
* Carcass yield.
* By-product quantities.
* Processing losses.
* Cost per live bird.
* Cost per kilogram.
* Realized revenue.
* Profitability.

A harvested bird must not remain in the live population.
Processing must generate product inventory from verified output records.
Do not generate a second stock receipt for processing output that already exists in inventory.
Do not infer an actual carcass weight from an industry benchmark.
Distinguish measured yields from estimated yields.
Preserve slaughter records, output line items, by-products, transport, cold-chain records and food safety checklists.
Where sufficient measurements exist, reconcile input and output material balances using appropriate units and justified tolerances.
Preserve existing safety warnings and cancellation restrictions.

## 18. Housing and environmental intelligence

Connect housing, flock occupancy, environmental measurements and existing equipment records.
Automatically calculate where adequate information exists:

* Birds per pen.
* Birds per house.
* Birds per square metre.
* Usable floor area.
* Total live biomass.
* Biomass density.
* Housing capacity.
* Feeder ratios.
* Drinker ratios.
* Water consumption.
* Water per bird.
* Water-to-feed ratio.
* Environmental trends.
* Applicable deviations from management targets.

Use relevant equipment, breed, production stage, age, management system and location information.
Do not use one universal stocking density limit for every farm, jurisdiction or management system.
Distinguish recommended husbandry standards, equipment specifications, farm-configured targets and legally enforceable requirements.
Preserve environmental measurement provenance, sensor timestamps and data-quality indicators.
Do not invent unavailable measurements.
Clearly distinguish saved housing configurations from unsaved quick calculations.

## 19. Health, welfare and food safety intelligence

Connect mortality, health cases, treatment records, testing, environmental observations and existing Farm Vision functionality.
Preserve every existing health workflow.
Automatically calculate appropriate trends and display relevant existing warnings.
Preserve:

* Treatment dates.
* Treatment history.
* Applicable withdrawal information.
* Test results.
* Case history.
* Food safety records.
* Cold-chain observations.
* Original safety and clinical cautionary language.

Do not present suspected conditions as confirmed diagnoses.
Do not automatically prescribe treatment.
Do not let AI interpretations create confirmed mortality, clinical or financial records without appropriate validation.
Do not weaken withdrawal checks, biosecurity controls or food safety safeguards.
Do not convert a completed checklist into an unsupported regulatory certification.

## 20. Agricultural mathematical intelligence engine

Create a centralized or coherently organized deterministic calculation service appropriate to the existing architecture.
Audit and reuse correct existing formulas.
Do not scatter competing implementations of the same formula throughout pages.
Create a formula registry or equivalent documented calculation library.
Every calculation must define:

* Unique identifier.
* Metric name.
* Purpose.
* Formula version.
* Required inputs.
* Data sources.
* Input units.
* Output units.
* Applicable production categories.
* Applicable breeds or strains.
* Applicable age ranges.
* Applicable production stages.
* Applicable management systems.
* Reporting periods.
* Inclusion and exclusion criteria.
* Source reference.
* Source publication or edition.
* Assumptions.
* Valid input ranges.
* Missing-data behavior.
* Precision and rounding rules.
* Validation requirements.
* Associated test cases.

Use the correct methodology for the specific task.
Correct objectively verified calculation errors within the authorized scope.
Do not silently change established metric definitions.
Where a new methodology materially differs from existing behavior, version it, preserve historical comparability and obtain approval if an unresolved business-policy choice is required.

## 21. Mathematical categories to implement and verify

Population mathematics:
Population balances, mortality, livability, culling, transfer reconciliation and age.
Growth mathematics:
Mean body weight, sample averages, average daily gain, relative growth, growth deviations and weight uniformity.
Nutrition mathematics:
Feed consumption, feed per bird, feed conversion, water consumption, water-to-feed ratio and production-stage requirements.
Broiler mathematics:
Biomass, production efficiency, growth forecasting, harvest readiness, carcass yield and processing yield.
Layer mathematics:
Hen-day production, hen-housed production, hen-day exposure, cumulative egg production, egg mass, feed per egg, feed per dozen eggs and grade distribution.
Inventory mathematics:
Movement balances, reservations, availability, package conversions, wastage, stock valuation, stock coverage and procurement requirements.
Housing mathematics:
Usable area, population density, biomass density, equipment capacity and environmental metrics.
Financial mathematics:
Revenue, expenses, allocated production costs, inventory costs, margins, cash profit, economic profit and break-even prices.
Statistical mathematics:
Means, medians, weighted averages, standard deviations, coefficients of variation, rolling averages, trend analysis, outlier detection and justified confidence measures.
Forecasting mathematics:
Growth projections, expected egg production, feed demand, stock depletion, projected market readiness, projected cost and anticipated production.
Use advanced mathematics where it delivers measurable agricultural or commercial value.
Do not implement unnecessary mathematical complexity simply to describe Flockence as intelligent.

## 22. Initial formula examples

Verify each formula against its applicable authoritative methodology before implementation.
Live population:
Opening population + additions + incoming transfers − outgoing transfers − deaths − other valid removals.
Broiler FCR:
Total applicable feed consumed in kilograms divided by the defined applicable live weight or weight-gain denominator.
Maintain separate definitions for weight-gain-based, live-weight-based and mortality-adjusted methodologies.
Do not combine different FCR definitions into one unidentified metric.
Hen-day egg production:
Eggs produced during the applicable period divided by applicable live hen exposure, multiplied by 100.
For multi-day periods, use the correct cumulative hen-day denominator rather than simply the current population.
Stocking density:
Total live biomass in kilograms divided by usable floor area in square metres.
European Production Efficiency Factor:
Livability percentage multiplied by mean live weight in kilograms, divided by age in days multiplied by the applicable FCR, then multiplied by 100.
Verify the convention that livability is represented as a percentage, not a fractional value.
Coefficient of variation:
Applicable standard deviation divided by mean body weight, multiplied by 100.
Use the appropriate sample or population definition.
Feed coverage:
Eligible available feed in kilograms divided by justified expected daily consumption in kilograms.
Distinguish this forecast from a guaranteed stock duration.
Cost per saleable egg:
Appropriately allocated production costs divided by saleable eggs for the corresponding reporting period.
Use verified allocation policies and matched periods.
These examples are not a complete formula library.

## 23. Industry standards and verified reference library

Research and verify applicable methodologies using authoritative primary sources.
Initial references:
Aviagen Ross Broiler Management Handbook 2025:
https://ross-intl.aviagen.com/assets/Tech_Center/Ross_Broiler/Aviagen-ROSS-Broiler-Handbook-EN.pdf
Hy-Line Brown Commercial Layers International Standards, December 2025:
https://www.hyline.com/filesimages/Hy-Line-Products/Hy-Line-Product-PDFs/Brown/BRN%20STD%20ENG.pdf
Also research applicable current material from:

* Aviagen.
* Cobb-Vantress.
* Hy-Line.
* Lohmann Breeders.
* Other supported poultry genetics providers.
* FAO.
* WOAH.
* Agricultural universities.
* Agricultural extension services.
* National agricultural authorities.
* Veterinary authorities.
* Food safety authorities.
* Animal welfare authorities.

Verify each source and its edition.
Do not invent references, targets, coefficients, performance curves or citations.
Respect licensing and publication rights when incorporating reference tables.
Maintain clear distinctions between:

* Actual farm observations.
* Calculated farm results.
* Farm-configured targets.
* Breed performance objectives.
* Scientific benchmarks.
* Equipment specifications.
* Legal requirements.

Breed performance objectives are not guaranteed production outcomes.
Management recommendations are not automatically regulatory requirements.

## 24. Context-aware formula selection

Select the appropriate calculations using verified farm context.
Consider:

* Species.
* Breed.
* Strain.
* Broiler or layer production.
* Age.
* Production stage.
* Sex where relevant.
* Housing configuration.
* Free-range, floor, cage or other supported management systems.
* Applicable equipment.
* Farm location.
* Climate context.
* Historical performance.
* Available measurements.
* Configured farm targets.
* Applicable jurisdiction.

Do not apply broiler growth standards to laying flocks.
Do not calculate layer production rates for broilers.
Do not compare incompatible reporting periods.
Do not combine incompatible units or data definitions.
When required context is missing, qualify or suppress the result rather than choosing an arbitrary methodology.

## 25. Mathematical accuracy and precision

Use integer quantities for indivisible items such as birds and eggs.
Use appropriate decimal or fixed-point representations for financial calculations and measured quantities.
Normalize compatible physical units.
Do not combine incompatible units.
Perform calculations at suitable precision.
Round only at defined boundaries.
Do not introduce material accumulation errors through repeated rounding.
Handle zero denominators explicitly.
Return unavailable where a metric cannot be calculated.
Do not substitute zero for missing information.
Do not extrapolate beyond justified applicability without identifying assumptions.
Validate population and inventory conservation relationships.
Independently verify formula results against known reference calculations and test cases.

## 26. Advanced forecasting

Use historical records to generate useful predictions where adequate information exists.
Begin with transparent methods:

* Rolling averages.
* Weighted averages.
* Growth-curve comparisons.
* Trend-based projections.
* Contextual reference-curve adjustments.

Use more sophisticated statistical methods only where sufficient data and validation support them.
For every forecast, identify:

* Generation timestamp.
* Forecast period.
* Input observations.
* Method version.
* Assumptions.
* Data sufficiency.
* Known limitations.
* Appropriate uncertainty or plausible range.

Backtest forecasting methods.
Compare them against simple baseline models.
Do not ship a more complex forecasting method unless it provides demonstrable value.
Do not present forecasts as actual production.
Do not create confirmed livestock, stock or financial transactions from predictions.

## 27. Automatic use of existing connected information

Audit and reuse existing information from:

* Farm profiles.
* Flock records.
* Daily observations.
* Inventory.
* Financial records.
* Supplier records.
* Existing camera integrations.
* Environmental sensors.
* Smart devices.
* Existing weather services.
* Existing AI analysis.
* WhatsApp.
* AURA.
* Existing uploaded records.

Where an appropriately assigned and validated sensor already provides a measurement, do not require the farmer to manually enter the same measurement again.
Track source, identity, timestamp and freshness.
Deduplicate repeated integration events.
Provide appropriate corrections for stale or incorrect information.
Do not automatically infer death from a missing camera detection.
Do not assume purchased stock has been consumed.
Do not permit unverified AI information to override confirmed records.
Do not introduce new paid services or external sensitive-data transfers without authorization.

## 28. Separate AI from deterministic calculations

Use deterministic services for:

* Population.
* Inventory.
* Finance.
* Unit conversion.
* Production metrics.
* Verified agricultural formulas.
* Transaction reconciliation.

Use AI where appropriate for:

* Explaining results.
* Summarizing farm conditions.
* Interpreting unusual trends.
* Assisting with original observations.
* Explaining reports.
* Existing visual analysis.
* Suggesting matters requiring human review.

Do not use a language model as the authoritative calculator for financial balances, bird populations or inventory transactions.
Every AI-proposed transaction must be validated through the same authoritative domain service as a manually submitted transaction.
Never invent observations.
Never silently change production records.

## 29. Data classifications and provenance

Clearly distinguish:

* Recorded observations.
* Measured sensor information.
* Deterministically calculated values.
* Estimated values.
* Forecast values.
* Industry targets.
* Unverified information.
* Pending offline information.
* Stale data.
* Unavailable data.
* Discrepancies.
* Corrected records.

Every important calculated metric should be traceable to its source records, applicable formula version, reporting period and relevant assumptions.
Provide concise explanations such as “How calculated” or “View source records” where appropriate.
Do not force farmers to read mathematical documentation during ordinary daily operations.
Make detailed calculations available through progressive disclosure.

## 30. Exception-driven farm management

The dashboard should prioritize what actually requires human attention.
Use reliable existing information to identify:

* Unexpected mortality.
* Missing observations.
* Feed depletion risk.
* Stock discrepancies.
* Abnormal water consumption.
* Production deviations.
* Unexpected growth patterns.
* Environmental exceptions.
* Withdrawal conflicts.
* Cold-chain exceptions.
* Expiring stock.
* Inconsistent transactions.
* Missing source information.
* Stale sensor information.

Group related warnings.
Do not show the same underlying alert repeatedly in different forms.
Prioritize genuine urgent issues.
Use appropriate validated thresholds.
Explain why an alert occurred, which records triggered it and what needs verification.
Do not invent universal veterinary or regulatory thresholds.
Do not automatically initiate irreversible or clinical actions.

## 31. Data quality and reconciliation center

Create a coherent interface or consolidate existing functionality for reviewing data-quality problems.
Identify:

* Duplicate transactions.
* Negative stock.
* Negative populations.
* Unbalanced movements.
* Orphaned records.
* Missing flock relationships.
* Inconsistent units.
* Missing observations.
* Incomplete financial allocations.
* Stale measurements.
* Conflicting records.
* Incorrect calculated balances.

Classify severity and operational impact.
Provide authorized adjustment, amendment or reversal workflows.
Never silently rewrite historical records.
Maintain original values, corrected values, timestamps, reasons and authorized actor identity.
Recalculate affected balances, reports and forecasts after accepted corrections.
Preserve historical auditability.

## 32. Concurrency, synchronization and historical consistency

Guarantee correct behavior when:

* Multiple workers record activities simultaneously.
* The same event is retried.
* An offline record synchronizes later.
* A transaction is cancelled.
* A historical record is corrected.
* Records arrive out of order.
* Sensors send duplicate observations.
* Integrations temporarily fail.
* A flock moves.
* Stock lots are split or merged.
* Financial transactions are reversed.

Use appropriate transaction isolation, idempotency keys, unique constraints, cache invalidation and reconciliation.
Prevent unsupported negative stock or population.
Preserve effective event time, recording time and farm timezone.
Never represent a queued offline record as a confirmed server transaction.
Do not silently discard synchronization conflicts.

## 33. Premium Flockence Field visual identity

Create an original, professional agricultural design system.
Combine:

* Potri's agricultural workflow simplicity.
* Livestock Management System's record organization.
* Vuexy's reusable component consistency.
* Metronic's enterprise visual refinement.
* Flockence's existing agricultural intelligence.

The application must look like a sophisticated agricultural operating system.
Avoid a generic administration template decorated with farm icons.
Use:

* Forest-green navigation.
* Warm neutral backgrounds.
* White operational surfaces.
* Restrained natural accents.
* Fine borders.
* Consistent outline icons.
* Clear typography.
* Disciplined spacing.
* Accessible semantic status colors.
* Professional tables.
* Meaningful charts.
* Predictable actions.
* Selective agricultural photography.

Avoid:

* Excessive gradients.
* Glass effects.
* Unnecessary animations.
* Cartoon imagery throughout the application.
* Oversized dashboard headings.
* Randomly colored cards.
* Inconsistent icons.
* Excessive pills.
* Oversized marketing hero sections inside operational screens.
* Unnecessary decoration behind data.

Preserve the existing official Flockence name and logo.
Do not replace the official logo without authorization.
Flockence Field is the internal proposed design-system name, not authorization to rename the company or product.

## 34. Design tokens and visual standards

Create one semantic token system using the existing project's styling architecture.
Initial suggested colors:

* Forest sidebar: #153D2D
* Primary green: #28754D
* Primary hover: #1E6140
* Soft green: #E5EFE6
* Harvest gold: #C89A46
* Canvas: #F5F7F3
* Card surface: #FFFFFF
* Secondary surface: #F0F4EF
* Main text: #203029
* Secondary text: #617166
* Border: #DDE5DD
* Success: #237A4B
* Warning: #956000
* Danger: #B42318
* Information: #2563A0

Verify contrast and refine these values where appropriate.
Use semantic roles for foregrounds, surfaces, borders, selection, focus, hover, disabled states, charts and alerts.
Do not scatter hardcoded colors across individual pages.
Use a properly licensed professional sans-serif font or suitable existing system font.
Typography:

* Main page title: 24–28 px, semibold.
* Section heading: 16–18 px.
* Card heading: 14–16 px.
* Body: 14–15 px.
* Supporting labels: 12–13 px.
* KPI values: 26–32 px.
* Tabular numerals for quantities and money.

Use a consistent 4 px spacing system.
Standard increments: 4, 8, 12, 16, 20, 24, 32, 40 and 48 px.
Recommended geometry:

* Desktop sidebar: 240–260 px.
* Collapsed sidebar: 72–80 px.
* Header: 60–64 px.
* Desktop content padding: 24 px.
* Card gaps: 16–24 px.
* Card radius: 8–10 px.
* Button radius: 6–8 px.
* Desktop control height: 38–42 px.
* Mobile touch targets: at least 44 px.
* Standard table rows: 44–48 px.

Use restrained shadows and appropriate borders.
Preserve supported appearance settings, theme modes, language and direction behavior.
If dark mode exists, make the entire design system consistent in dark mode.
Use existing preference persistence.

## 35. Complete split-screen login and authentication redesign

Redesign authentication pages to reflect the same premium agricultural identity.
Desktop login:
Create a beautiful full-height split-screen layout.
Left side: approximately 50–55% of the viewport.
Right side: approximately 45–50%.
LEFT PHOTOGRAPHIC PANEL
Use a high-resolution, professionally photographed poultry or agricultural farm.
The image should communicate healthy agricultural operations, food production and practical farming.
Prefer suitable commercial poultry housing, healthy flocks or authentic farm environments.
Do not use generic office imagery.
Use a restrained dark-green overlay to make white text readable.
Place the existing official Flockence logo in an appropriate upper position.
Suggested headline:
“One farm. One connected intelligence.”
Suggested supporting copy:
“Manage every flock, every feed bag and every production record from one connected agricultural workspace.”
Keep typography elegant and concise.
Do not overcrowd the photograph with marketing claims.
Do not use unlicensed photography.
Use the owner's existing approved farm photography or properly licensed assets.
Optimize image sizes and responsive crops.
RIGHT AUTHENTICATION PANEL
Use a clean white or warm-white background.
Center a login form with an approximately 380–440 px maximum width.
Include the existing supported:

* Official logo.
* Welcome heading.
* Email or applicable account identifier.
* Password field.
* Accessible password visibility control.
* Remember-me preference, if supported.
* Password recovery link, if supported.
* Primary sign-in button.
* Registration option, if supported.
* Existing alternate authentication methods.
* Existing multi-factor authentication.
* Existing legal and help links.
* Validation and error feedback.
* Loading and submission states.

Use browser-compatible autofill and password-manager behavior.
Maintain existing login actions and authentication mechanisms.
Do not collect credentials through the mockup.
Do not introduce an authentication bypass.
Do not weaken login security or expose private error details.
MOBILE LOGIN
Use a compact photographic header or appropriately simplified branded treatment above the form.
Prioritize immediate access to login fields.
Do not force users to scroll through a large marketing image.
Maintain keyboard accessibility and readable touch controls.
Apply the same system to existing registration, password reset, account recovery, session-expired, verification, access-denied and error pages.
Do not implement fake login or unsupported account options.

## 36. Shared application shell

Create or refactor one reusable application shell.
Include:

* Official Flockence branding.
* Collapsible navigation.
* Clearly identified active workspace.
* Expandable groups and relevant subnavigation.
* Existing global search.
* Existing farm or workspace context.
* Existing account and profile controls.
* Existing notifications where available.
* Existing synchronization and connection status.
* Responsive mobile navigation.
* Consistent page headers.
* Breadcrumbs where useful.
* Contextual primary actions.

Create one permission-aware navigation configuration.
Do not maintain unrelated desktop and mobile menus.
Preserve active states for nested routes and deep links.
Do not create nonfunctional search, notifications or workspace-switching controls.
Connect to actual supported functionality.
Keep unauthorized items hidden according to existing permission rules while retaining server-side enforcement.

## 37. Consolidated navigation architecture

Target nine principal agricultural workspaces.

1. Overview.
2. Daily operations.
3. Flocks & housing.
4. Production.
5. Health & biosecurity.
6. Inventory & supplies.
7. Business & finances.
8. Intelligence & reports.
9. Farm monitoring.

Retain Settings & administration separately.
Adapt the final grouping to verified functionality.
Remove genuinely redundant top-level pages.
Merge overlapping features into contextual tabs, details, drawers or focused subpages.
Do not merge everything into excessively long scrolling forms.
Preserve the unique capabilities formerly available from separate routes.
Maintain compatible redirects.
The farmer should understand where to go without knowing the technical structure of the backend.

## 38. Universal Record Activity system

Create one coherent activity-entry experience.
Make Record activity readily available from the application shell and relevant contextual screens.
Support all existing operational activity types, including:

* Mortality.
* Feed purchase.
* Feed receipt.
* Feed issue.
* Feed consumption.
* Egg collection.
* Egg grading.
* Egg packing.
* Weight recording.
* Water recording.
* Health observation.
* Treatment.
* Bird movement.
* Harvest.
* Processing.
* Product sale.
* Expense.
* Other verified existing activities.

Only request original information necessary for the chosen activity.
Automatically populate known context.
Show calculated values and relevant available quantities.
Where helpful, preview the important transaction consequences before confirmation.
Submit through the authoritative transaction service.
After successful validation, update every affected workspace.
Preserve existing validation, authorization, safety checks and offline functionality.
Avoid duplicate submissions and remount-related transaction duplication.
Do not make the farmer navigate through several pages to complete one real-world event.

## 39. Context-aware farm experience

Adapt the default presentation to the farm's actual production activities.
Broiler-only operations should prioritize broiler management.
Layer operations should prioritize egg production.
Mixed operations should have organized access to both.
Do not display irrelevant default widgets.
Preserve relevant configuration and authorized future functionality.
Maintain existing Guided and advanced view preferences where supported.
Use progressive disclosure rather than introducing a competing complexity system.
Farm workers should see their appropriate tasks.
Managers and owners should retain appropriate access to more detailed information.
Do not invent new role permissions.

## 40. Farm overview redesign

Rebuild the existing overview into a clear operating dashboard.
The dashboard must answer:
What is happening?
What needs attention?
What should I do next?
Recommended hierarchy:
First: page heading, farm context and Record activity.
Second: four to six relevant KPI cards, depending on available information and screen width.
Use existing or verified authoritative metrics such as live birds, live broilers, live layers, egg production, available feed, recorded mortality and appropriate financial summaries.
Third: needs attention, urgent warnings and daily activities.
Fourth: separated broiler and layer production summaries.
Fifth: active flock records.
Sixth: appropriately grouped supporting information.
Retain existing dashboard capabilities, including:

* Production summaries.
* Mortality.
* Environmental information.
* Procurement.
* Weather.
* Tasks.
* Cameras.
* Economics.
* Action queues.
* Flock lifecycles.
* Quick actions.
* Production paths.
* Relevant farm data flow.

Consolidate repetitive information.
Do not place all metrics above the fold.
Preserve existing critical health, withdrawal and safety warnings.
Do not display synthetic production figures or fabricated historical charts.

## 41. Daily operations workspace

Existing reference route: /operations.
Create focused daily activity workflows.
Organize daily checks into:

* Flock and date.
* Mortality.
* Feed and water.
* Weight.
* Environment.
* Welfare observations.
* Notes.
* Submission.

Automatically populate current calculated population, house assignment and other known context.
Do not require the farmer to manually calculate remaining birds or feed.
Retain weight records, mortality records, adjustments, feed usage, water readings, recent records and cancelled records.
Preserve original cancellation semantics and reasons.
Keep offline states and synchronization behavior accurate.
Move specialized harvest, processing, by-products, transport and food safety workflows into the Production workspace when appropriate.
Maintain access from relevant daily operational contexts.
Do not create duplicate transaction services.

## 42. Flocks & housing workspace

Consolidate existing /batches and /housing functionality.
Organize:

* Active flocks.
* Historical flocks.
* Flock details.
* Flock creation.
* Bird movements.
* Houses.
* Pens.
* Housing equipment.
* Occupancy.
* Lifecycle.
* Existing housing assessments.

Use professional lists and detail views.
Present identity, production type, age, population, location, status and relevant actions.
Keep Start a new flock clearly accessible.
Use progressive disclosure for advanced setup information.
Preserve source information, placement dates, harvest planning, edit workflows and mortality shortcuts.
Preserve flock deletion restrictions and typed confirmations.
Organize housing dimensions, equipment, feeders, drinkers, ventilation, heating and water storage.
Present existing housing layouts, capacity calculations, standards and performance clearly.
Use authoritative flock assignments and population calculations for occupancy.
Do not create competing housing population balances.

## 43. Production workspace

Consolidate existing /layers, /layers/packing and appropriate existing processing functions.
Create clearly differentiated:
BROILER OPERATIONS

* Growth.
* Harvesting.
* Slaughter records.
* Processing.
* Processing outputs.
* By-products.
* Transport.
* Food safety.
* Relevant production history.

LAYER OPERATIONS

* Egg collection.
* Egg grading.
* Egg packing.
* Loose stock.
* Packed stock.
* Collection history.
* Production indicators.

Preserve all original supported functions.
Keep recording forms focused.
Connect production to authoritative inventory and finance.
Use the correct category-specific metrics.
Keep measurements, forecasts and targets distinct.
Do not create a new transaction simply because an existing production activity is shown in a different workspace.

## 44. Health & biosecurity workspace

Consolidate existing /health and /vision functionality.
Preserve:

* Health overview.
* New health problem.
* Active cases.
* Treatments.
* Tests.
* Case history.
* Farm Vision.
* Photograph capture and uploads.
* Existing AI findings.
* Existing reports.
* Withdrawal checks.

Use a concise health summary, case lists and focused details.
Distinguish suspected, active, under treatment, resolved and closed information according to existing statuses.
Organize Farm Vision into subject selection, image capture or upload, relevant flock context and existing findings.
Preserve all existing analysis limitations.
Do not alter model providers, prompts or automatic record behavior unless a separately authorized correction is required for integrity.
Do not imply clinical certainty from a visual prediction.

## 45. Inventory & supplies workspace

Consolidate existing /inventory and /suppliers.
Include:

* Current stock.
* Feed stock.
* Medicines and other supported stock.
* Supplier directory.
* Purchases and receipts.
* Stock lots.
* Storage locations.
* Transfers.
* Consumption.
* Cold-chain records.
* Temperature records.
* Reconciliation.

Display available stock using the authoritative inventory ledger.
Provide clear product, lot, quantity, unit, storage and relevant cost information.
Preserve expiry and review dates.
Use structured supplier records inspired by the Livestock Management System.
Preserve existing supplier fields, search, filters, inactive controls and actions.
Do not invent supplier balances, CRM capabilities or purchase-history values.
Keep purchasing and financial accounting connected to existing transactions.
Do not duplicate processing-generated stock.

## 46. Business & finances workspace

Consolidate existing /finances and relevant financial presentation.
Organize existing capabilities into:

* Financial overview.
* Feed purchases.
* Expenses.
* Sales.
* Orders.
* Household use.
* Payments, where supported.
* Transaction history.
* Profitability.

Keep live bird sales and product sales distinct.
Preserve currencies, financial precision, allocations, stock checks and accounting rules.
Household use must not become revenue.
Preserve existing WhatsApp and AURA order functionality.
Maintain distinctions between cash profit and economic profit.
Use linked authoritative operational and financial records.
Do not double-count inventory purchases, consumption costs, revenue or expense allocations.
Do not fabricate profitability from incomplete records.

## 47. Intelligence & reports workspace

Consolidate existing:

* /performance
* /layers/performance
* /planning
* /trace
* /reports
* /farm-data

Organize:

* Broiler performance.
* Layer performance.
* Planning.
* Forecasts.
* Traceability.
* Reports.
* Exports.
* Data quality.
* Authorized farm data.

Use the same analytical design system throughout.
Preserve production selectors, reporting periods, reporting-window constraints, existing denominator rules and data-coverage indicators.
Maintain actual and estimated growth targets, lifecycle forecasts and decision modes.
Clearly distinguish actual measurements from forecasts.
Preserve source identifiers, trace-code lookup and existing traceability chains.
Do not manufacture traceability events.
Preserve batch profitability, sales, inventory, temperature and authorized owner-level exports.
Preserve existing owner and supervisor restrictions for farm data.
Do not add unsupported export formats or external submissions.

## 48. Farm monitoring workspace

Consolidate existing /cameras and /devices.
Retain distinct tabs or focused subviews for:

* Cameras.
* Live streams.
* Available still images.
* Existing recordings.
* Smart devices.
* Sensors.
* Gateways.
* Environmental observations.

Show actual connection states and measurement timestamps.
Preserve existing camera providers, connection settings and streaming behavior.
Do not display fake live feeds.
Do not expose private URLs, credentials or sensitive configuration.
Do not introduce new IoT providers or change remote-device operation without authorization.

## 49. Settings and remaining pages

Redesign /settings and all additional discovered administration routes.
Preserve existing:

* Account and security.
* Team and permissions.
* Appearance.
* Storage and synchronization.
* Other supported configuration.

Use consistent grouped settings panels.
Preserve every existing control and permission restriction.
Do not add new security policies.
Apply the same component system to remaining detail pages, auxiliary routes, authentication, empty pages, error pages and restricted-access pages.
The identified routes are a minimum known scope, not a substitute for full repository discovery.

## 50. Standardized page layouts

Every operational page should use an appropriate variant of one consistent structure:

* Page title.
* Concise description.
* One primary action.
* Relevant secondary actions.
* Applicable summary metrics.
* Search, tabs and filters where appropriate.
* Main records or operational content.
* Supporting details.
* Consistent loading, empty, error and restricted states.

Align headers, cards, forms, tables and filters horizontally.
Use an appropriate responsive grid, preferably 12 columns where compatible with the existing application.
Align adjacent card headings, controls and padding.
Use matching dimensions for related KPI cards.
Symmetry means disciplined alignment, balance and consistency.
Do not force unrelated content into equal-height boxes that create unnecessary empty space.
Do not create randomly styled pages.

## 51. Reusable component system

Implement or consolidate reusable components including:
AppShell, Sidebar, TopBar, PageHeader, Breadcrumbs, SectionHeader, ContentCard, MetricCard, StatusBadge, AlertPanel, ActionQueue, DataTable, FilterBar, SearchField, Tabs, FormField, FormSection, NumberField, EmptyState, ErrorState, LoadingSkeleton, ConfirmDialog, Modal, Drawer, DetailPanel, ChartContainer, Timeline, Progress, Pagination, Tooltip, Avatar, Menu, Notification and Toast.
Use shared variants.
Support applicable default, hover, active, focus, loading, disabled and error states.
Preserve theme and accessibility behavior.
Do not create unrelated implementations of the same visual component.
Reuse suitable existing libraries.
Select one coherent icon approach, table approach and chart approach.
Avoid unnecessary dependencies.

## 52. Professional forms

Use familiar agricultural terminology.
Preserve required fields, valid ranges, units and validation.
Use visible labels.
Place units next to numerical controls.
Group related fields.
Keep critical warnings visible.
Move optional advanced information into appropriate expandable sections.
Use focused drawers or dialogs for short forms.
Use suitable full-page forms for complex operations.
Do not turn every task into a multi-step wizard.
Do not add unnecessary clicks simply to make the screen look cleaner.
Preserve unsaved changes, form values, errors, focus, pending submissions and successful-save states.
Use consistent feedback after an operation.
Do not trigger duplicate submission or create alternative transaction paths.

## 53. Professional tables

Create one consistent table design language.
Use:

* Clear headers.
* Readable row heights.
* Fine dividers.
* Consistent date formats.
* Correct units and currency.
* Aligned numerical columns.
* Clear statuses.
* Predictable row actions.
* Appropriate search and filters.
* Pagination and sorting where supported.
* Existing export actions.

Place infrequently used actions in a consistent menu.
Keep essential and safety-critical actions visible.
Do not use misleading client-side search over incomplete server-paginated data.
On mobile, use a suitable horizontal table region or responsive record cards.
Do not shrink text excessively to fit desktop tables on small screens.

## 54. Professional charts and graphical presentation

Use the existing chart library where practical.
Create consistent chart wrappers, axes, labels, legends, tooltips, status colors and responsive behavior.
Use time series for historical production, bars for comparable quantities, timelines for lifecycles and proportional charts only for valid part-to-whole data.
Preserve existing graphical housing layouts.
Do not create decorative charts without meaningful data.
Do not fabricate time series or performance improvements.
Distinguish measured, calculated, estimated, forecast, unavailable, stale and pending information.
Use real authorized farm records in production.
Sample data may exist only in clearly identified test fixtures and non-production previews.

## 55. Responsive and mobile-first behavior

Flockence must work exceptionally well on phones used inside poultry houses and other farm environments.
Consider outdoor lighting, quick record entry, work gloves, limited connectivity and users operating equipment.
Use:

* Readable typography.
* Sufficient contrast.
* Generous touch targets.
* Compact navigation.
* Accessible primary actions.
* Responsive forms.
* Appropriate mobile record cards.
* Consistent mobile drawers.
* Clear offline states.

Prevent horizontal page overflow.
Contain large tables, camera streams, charts and long identifiers.
Ensure dialogs accommodate the mobile keyboard.
Preserve mobile camera and upload capabilities.
Test at:
320, 375, 390, 768, 1024, 1280, 1440 and 1920 px.
Test portrait and landscape where relevant.
Do not optimize exclusively for desktop screenshots.

## 56. Accessibility

Target WCAG 2.2 AA.
Ensure:

* Appropriate contrast.
* Visible keyboard focus.
* Accessible labels.
* Semantic headings.
* Proper table semantics.
* Accessible icon-only controls.
* Suitable dialog focus management.
* Escape behavior where appropriate.
* Reduced-motion support.
* Screen-reader-friendly validation.
* Status indicators that do not rely on color alone.
* Readable error messages.
* Accessible forms and navigation.

Preserve existing language, locale and supported text-direction behavior.
Do not introduce unrelated translation changes.

## 57. Performance and maintainability

Keep the application responsive and operationally reliable.
Reuse existing architecture and dependencies.
Avoid unnecessary network requests and repeated calculation calls.
Use appropriate data caching with reliable invalidation.
Do not sacrifice financial or population consistency for optimistic performance.
Avoid unnecessary client bundles, heavyweight animations and oversized imagery.
Optimize login photography.
Use suitable route and component loading behavior.
Maintain clear module boundaries and testable domain services.
Do not introduce unnecessary microservices, framework migrations or complex infrastructure solely for the redesign.

## 58. Government and institutional readiness

The future direction includes authorized interfaces for:

* Governments.
* Ministries of agriculture.
* Veterinary authorities.
* Food safety authorities.
* Agricultural planning organizations.
* Cooperatives.
* Other authorized institutions.

Prepare the shared presentation system and documented data definitions for future institutional use.
Future reporting may include:

* Registered farms.
* Verified poultry populations.
* Broiler production.
* Layer production.
* Egg production.
* Meat production.
* Regional agricultural capacity.
* Animal health trends.
* Feed requirements.
* Food supply information.
* Traceability.
* Agricultural economic indicators.

Future institutional dashboards should consume appropriately authorized, reconciled farm records.
Farmers should not have to re-enter information already produced through their normal operations.
This phase does not authorize:

* Government accounts.
* New institutional permissions.
* Government APIs.
* Cross-farm access.
* Public farm records.
* External inspection access.
* Automated regulatory submissions.
* External data-sharing services.
* Regulatory certification.
* Unsupported compliance claims.

Preserve tenant isolation.
Prepare a future architecture note covering data ownership, consent, provenance, aggregation, reporting periods, privacy and institutional authorization.
Do not implement external access until separately authorized.

## 59. Security and licensing

Preserve all existing security boundaries.
Never expose:

* Private keys.
* Service-role credentials.
* API secrets.
* Private camera endpoints.
* Authentication tokens.
* Production database credentials.
* Sensitive farm information.

Do not include secrets in source code, screenshots, progress logs or documentation.
Do not weaken server authorization.
Do not trust frontend visibility as a security boundary.
Do not introduce external tracking or vendor redirects.
Do not import public demo credentials into production.
Do not ship proprietary reference code without appropriate licensing.
Treat uploaded packages as private reference materials.
Report discovered security issues without revealing secret values.
Use isolated development environments for testing.

## 60. Mandatory continuous development update log

Create and maintain the following project documents, adapting locations to the existing repository conventions:
docs/flockence-modernization/MASTER_PLAN.md
docs/flockence-modernization/PROGRESS_LOG.md
docs/flockence-modernization/FEATURE_PARITY.md
docs/flockence-modernization/ROUTE_MAPPING.md
docs/flockence-modernization/DATA_SOURCE_MAP.md
docs/flockence-modernization/FORMULA_REGISTRY.md
docs/flockence-modernization/DECISIONS.md
docs/flockence-modernization/TEST_RESULTS.md
docs/flockence-modernization/KNOWN_ISSUES.md
docs/flockence-modernization/ROLLBACK.md
docs/flockence-modernization/INSTITUTIONAL_READINESS.md
The progress log must be updated:

* At the start of every implementation phase.
* After every meaningful completed milestone.
* After important verification runs.
* When a blocker is discovered.
* When an important architectural decision is made.
* At the end of each working session.

For every update, record:
Date and time:
Phase:
Task:
Status:
What was discovered:
What was changed:
Files affected:
Existing functionality preserved:
Duplicate entry eliminated:
Mathematical or data-integrity impact:
Tests performed:
Tests passed:
Tests failed:
Outstanding issues:
Next action:
Approval required: Yes or No.
Use factual statuses:
Not started.
In progress.
Implemented, pending verification.
Verified.
Blocked.
Approval required.
Do not claim work is complete merely because code was written.
Do not invent percentages, test outcomes or completion estimates.
Maintain an actual completion checklist derived from verified tasks.
If an update log is exposed through the application, keep it owner-only or otherwise appropriately authorized, read-only and free of secrets and internal security details.
Prefer repository documentation as the authoritative development log.
An in-application release-note view must not expose confidential engineering information to ordinary farm users.

## 61. Implementation sequence and completion gates

Execute in the following order, adapting safely where repository dependencies require it.

### PHASE 0 — Baseline and discovery

Inspect all source code, existing services, routes, tests and reference materials.
Create inventories and capture baseline evidence.
Completion gate: existing capabilities, architecture and limitations are documented.

### PHASE 1 — Data source and duplication audit

Map authoritative sources, repeated forms, duplicate calculations and data dependencies.
Completion gate: every critical operational quantity has an identified source and migration strategy where necessary.

### PHASE 2 — Transaction consistency

Consolidate shared services and repair verified duplicate transaction paths.
Implement or verify idempotency, concurrency and correction safeguards.
Completion gate: population, inventory and financial movements remain consistent.

### PHASE 3 — Mathematical intelligence

Build or consolidate the formula registry, verified methodologies, unit conversions and deterministic calculations.
Completion gate: reference-based calculation tests pass.

### PHASE 4 — Connected agricultural workflows

Connect population, feed, egg production, processing, housing, health, inventory and finances.
Completion gate: existing events automatically update relevant dependent information without double-counting.

### PHASE 5 — Design system

Implement semantic tokens, typography, spacing, themes, shared states and reusable components.
Completion gate: component consistency and accessibility are verified.

### PHASE 6 — Application shell and login

Implement shared navigation, desktop and mobile shell, split-screen authentication and consistent supporting pages.
Completion gate: existing authentication and navigation remain functional.

### PHASE 7 — Unified activity forms

Eliminate repeated fields, implement automatic context retrieval and consolidate operational entry forms.
Completion gate: routine activities require only original observations and necessary confirmations.

### PHASE 8 — Main farm overview

Implement the premium dashboard and exception-driven hierarchy.
Completion gate: dashboard information is accurate, understandable and responsive.

### PHASE 9 — Core farm workspaces

Redesign Daily operations, Flocks & housing, Production and Health & biosecurity.
Completion gate: all corresponding unique existing capabilities remain available.

### PHASE 10 — Resources and business

Redesign Inventory & supplies, Business & finances and Farm monitoring.
Completion gate: stock, finances, devices and cameras retain validated behavior.

### PHASE 11 — Intelligence and administration

Redesign reporting, performance, planning, traceability, farm data, settings and all remaining routes.
Completion gate: reporting and permissions remain correct.

### PHASE 12 — Forecasting and exception management

Implement or refine justified forecasting and data-quality presentation.
Completion gate: estimates are validated, identifiable and not confused with actual records.

### PHASE 13 — Full regression and visual quality review

Test every route, operation, role, screen size, state and relevant integration.
Compare before-and-after screenshots.
Completion gate: no unapproved loss of functionality or security regression.

### PHASE 14 — Final delivery and deployment readiness

Complete documentation, outstanding-issue reporting, rollback instructions and readiness assessment.
Completion gate: all completed claims have verification evidence.
Continue through all authorized phases without requesting routine approval.
Do not stop after producing the first dashboard mockup.

## 62. Mandatory acceptance scenario: feed purchase and consumption

Given four bags weighing 50 kg each are purchased and received:
Verify recorded stock equals 200 kg.
Record actual consumption of 100 kg.
Verify 100 kg remains within the relevant stock scope.
Verify consumption history and applicable cost allocation.
Verify one cash purchase expense, not an additional duplicate expense from consumption.
Verify dashboard, inventory, daily operations and applicable reports agree.

## 63. Mandatory acceptance scenario: feed issue versus consumption

Given 200 kg is available at the warehouse:
Issue 100 kg to a poultry house.
Verify warehouse stock becomes 100 kg.
Verify house stock becomes 100 kg.
Verify total farm stock remains 200 kg.
Record actual consumption of the issued 100 kg.
Verify total farm stock becomes 100 kg.
Verify no duplicate deduction.

## 64. Mandatory acceptance scenario: mortality

Place 1,000 birds.
Record one death.
Verify 999 live birds remain.
Verify mortality history.
Verify every applicable dashboard, flock, housing, planning and report view reflects the authoritative balance.
Verify no second manual bird-count entry is required.

## 65. Mandatory acceptance scenario: bird transfer

Transfer 100 birds between existing houses.
Verify the source decreases by 100.
Verify the destination increases by 100.
Verify total farm population remains unchanged.
Verify no mortality or duplicate movement.

## 66. Mandatory acceptance scenario: egg lifecycle

Record 950 collected eggs and 30 rejected eggs.
Verify 920 saleable eggs.
Pack 900 eggs.
Verify 20 loose eggs and 900 packed eggs.
Sell 300 packed eggs.
Verify 620 saleable eggs remain.
Verify 600 packed eggs and 20 loose eggs.
Verify revenue and inventory update exactly once.

## 67. Mandatory acceptance scenario: harvest and processing

Record a supported harvest and processing event.
Verify correct live-population reduction.
Verify product and by-product stock is created from verified outputs.
Verify output stock is not duplicated.
Verify applicable traceability, financial and safety records remain linked.

## 68. Mandatory acceptance scenario: duplicate submission

Submit the same identifiable transaction multiple times.
Verify one authoritative transaction effect.
Verify retry-safe user feedback.
Verify no duplicate mortality, stock, sales or expense records.

## 69. Mandatory acceptance scenario: historical correction

Correct an authorized historical operation.
Verify affected balances and historical reporting periods reconcile.
Verify original records remain auditable.
Verify correction reason, timestamp and authorized actor are recorded.

## 70. Mandatory acceptance scenario: offline synchronization

Record an activity offline.
Verify it is identified as pending.
Synchronize.
Verify it is accepted once.
Verify all dependent workspaces update correctly.
Verify conflicting records receive appropriate reconciliation treatment.

## 71. Mandatory acceptance scenario: insufficient data

Calculate metrics without required measurements.
Verify unavailable or appropriately qualified estimated results.
Verify no invented measurements, fabricated forecasts or incorrect zeros.
Test zero denominators and invalid units.

## 72. Mandatory acceptance scenario: security and role isolation

Attempt unauthorized access to another farm's records.
Verify access is denied.
Verify all existing role restrictions remain intact.
Test direct links and backend requests, not merely hidden menu items.

## 73. Mandatory acceptance scenario: feature parity

Compare the original feature inventory with the redesigned application.
Verify every unique original capability remains reachable.
Verify removed pages have documented replacement locations.
Verify previous supported deep links are handled.
Verify no historical records were deleted through consolidation.

## 74. Mandatory acceptance scenario: mathematical accuracy

Compare implemented calculations with independently calculated reference examples.
Verify applicable:

* Formula definitions.
* Denominators.
* Units.
* Precision.
* Reporting windows.
* Production category.
* Breed applicability.
* Missing-data handling.
* Versioning.
* Source provenance.


## 75. Mandatory acceptance scenario: concurrent transactions

Simultaneously submit transactions competing for the same limited inventory or population.
Verify final authoritative balances remain valid.
Verify no race-condition duplication or unsupported negative values.

## 76. Full regression testing requirements

Verify every redesigned page and major subpage.
Confirm:

* Existing supported routes and deep links.
* Existing external API contracts.
* Existing data relationships.
* Existing valid permissions.
* Existing validations.
* Existing forms.
* Existing exports.
* Existing integrations.
* Existing camera behavior.
* Existing smart-device behavior.
* Existing AI workflows.
* Existing offline behavior.
* Existing synchronization.
* Existing cancellation restrictions.
* Health and withdrawal safeguards.
* Food safety safeguards.
* Cold-chain safeguards.
* Historical record integrity.
* Correct transaction consistency.
* Mathematical accuracy.
* Responsive layouts.
* Keyboard accessibility.
* Loading states.
* Empty states.
* Error states.
* Restricted states.

Where forms or internal payloads change intentionally, verify backward compatibility or document the authorized internal change.
Run the existing test suite.
Add targeted unit, integration and frontend regression tests.
Use appropriate existing testing libraries or compatible alternatives where necessary.
Run production builds, linting and type checks.
Do not disable tests or suppress errors to claim success.
Investigate redesign-related failures.
Keep pre-existing failures separate.

## 77. Visual quality assurance

Capture before-and-after screenshots of every main page and major subpage.
Include:

* Login.
* Main dashboard.
* Daily operations.
* Flock details.
* Housing.
* Egg production.
* Egg packing.
* Broiler operations.
* Health.
* Farm Vision.
* Inventory.
* Suppliers.
* Finances.
* Reports.
* Performance.
* Traceability.
* Monitoring.
* Settings.
* Mobile navigation.
* Common dialogs and drawers.
* Important empty and error states.

Compare pages side by side.
Check consistent typography, padding, card alignment, table styles, buttons, status indicators, icons and graphical presentation.
Check desktop, tablet and mobile.
Correct visual inconsistencies before completion.
Do not describe a single successful dashboard screenshot as a completed application redesign.

## 78. Approval policy

You are authorized to make routine implementation decisions independently.
Do not ask for approval for:

* Design-token refinement.
* Component architecture.
* Typography.
* Spacing.
* Layout.
* Icon selection from authorized sources.
* Navigation grouping.
* Removal of genuinely redundant interfaces.
* Existing-feature relocation.
* Responsive design.
* Shared form implementation.
* Automatic population of known fields.
* Appropriate verified deterministic formulas.
* Unit conversions.
* Shared-service refactoring.
* Backward-compatible development changes.
* Test fixtures.
* Regression testing.
* Documentation.
* Correcting verified visual and integrity regressions.

Request approval only when:

1. An irreversible or destructive action is required.
2. Production data must be migrated or modified.
3. Live deployment or publication is required.
4. An official logo or brand replacement is proposed.
5. A material accounting or business policy must be selected or changed.
6. An agricultural or regulatory methodology cannot be resolved without a substantive policy decision.
7. New institutional permissions or external data sharing are required.
8. A commercial purchase, license or significant unapproved dependency is required.
9. Essential authorized access or manual CAPTCHA completion is unavailable.
10. A genuine security or legal blocker prevents safe continuation.

When approval is required, explain:

* Exact issue.
* Why it matters.
* Smallest proposed change.
* Available alternatives.
* Risks.
* Impact on existing records and functionality. 

Continue unrelated safe work rather than blocking the entire project.
Never treat ordinary engineering uncertainty as a reason to repeatedly request approval.

## 79. Required implementation deliverables

Deliver:

* Complete modernized Flockence frontend.
* Premium Flockence Field design system.
* Complete split-screen authentication experience.
* Shared application shell.
* Consolidated navigation.
* Reusable component library.
* Universal activity-entry system.
* Automatic field-population architecture.
* Authoritative data-source map.
* Domain transaction dependency map.
* Connected operational workflows.
* Agricultural formula registry.
* Formula reference documentation.
* Mathematical verification results.
* Forecast validation results where applicable.
* Data-quality and reconciliation implementation.
* Feature parity inventory.
* Removed and merged route mapping.
* Duplicate-entry elimination report.
* Complete development progress log.
* Architectural decision log.
* Before-and-after screenshots.
* Desktop, tablet and mobile verification.
* Accessibility review.
* Functional regression results.
* Build, lint and type-check results.
* Security and permission verification.
* List of changed files.
* Documented backend and API changes.
* Documented schema and migration changes.
* Documented formula and business-rule changes.
* Existing bugs discovered.
* Known issues and unverified areas.
* Rollback instructions.
* Deployment readiness assessment.
* Future government-dashboard architecture note.
* Institutional data-readiness documentation.

Do not claim completion where verification is missing.
Do not claim that no backend changes occurred if backend changes were necessary.
Document the exact purpose, effect and verification of every material change.

## 80. Final completion standard

The finished Flockence must feel like one coherent premium agricultural product.
Every page must visually belong to the same application.
Every important value must come from an identifiable source.
Every meaningful calculation must follow an appropriate verified methodology.
Every existing unique capability must remain available.
Every unnecessary duplicate interface must be removed.
Every unnecessary repeated data-entry requirement must be eliminated.
Every relevant transaction must update its dependent information automatically.
The farmer must be able to record what actually happened without manually administering the consequences.
Flockence must distinguish facts, calculated values, estimates, forecasts and discrepancies.
Flockence must ask for human input when original observations, professional judgment, missing information or authorized corrections are required.
The application must remain secure, reliable, auditable and maintainable.
The government-facing future must be supported by accurate internal data, not premature external access.
The ultimate goal is:
FLOCKENCE BECOMES THE INTELLIGENCE BEHIND THE FARM, NOT ANOTHER ADMINISTRATIVE RESPONSIBILITY FOR THE FARMER.
Begin immediately with the repository-wide audit.
Create the development progress log.
Inspect all reference materials.
Establish the baseline.
Proceed through the authorized implementation phases without unnecessary approval requests.
Deliver the working application and verification evidence, not merely a plan.

## Materials the owner listed

- Existing Flockence repository (frontend, backend, schema, migrations, services, calculations, tests).
- Vuexy build pack (private reference).
- Metronic Claude Comprehensive Handoff (private reference).
- Flockence Field interactive mockup (visual direction only; its sample data is not imported).
- An authorised development environment with sanitised test data and role test accounts (not yet provided; see KNOWN_ISSUES.md).
