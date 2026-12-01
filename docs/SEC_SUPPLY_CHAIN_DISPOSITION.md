# SEC-02–07: GHSA-gv7w-rqvm-qjhr applicability (2026-12-01)

Baseline: 110bf71c2967f4bbb663543fcaa20cbf35596b0d. GitHub's npm advisory is withdrawn due to ecosystem misidentification; upstream Deno API is fixed in 0.28.1. See https://github.com/advisories/GHSA-gv7w-rqvm-qjhr and https://github.com/evanw/esbuild/releases/tag/v0.28.1.

Static lock inventory: npm esbuild 0.28.2 (root, dev), npm esbuild 0.25.12 (nested drizzle-kit, dev). Parents: @esbuild-kit/core-utils (override 0.28.2), tsx, drizzle-kit. Both esbuild records contain integrity metadata. 570 non-root records; six optional bundled packages inherit parent tarball integrity; all resolved URLs use HTTPS npm registry. Not an instruction to suppress any alerts. No blanket upgrade of incompatible npm dependencies.

Applicability: withdrawn npm mapping is not applicable to the npm packages as such; Deno execution exclusion remains conditional on successful tracked-source scan and environment verification. CI guard verifies lock metadata, approved npm registry and TLS, denies binary override and scans tracked execution paths before install. Metadata is not a cryptographic attestation of publisher identity. Hostinger environment, Dependabot alerts, installed dependency tree, live smoke, and independent approval remain separate evidence gates. No production certification asserted.

Deployment branch parity candidate based on e50b888a096e3ab1f0fd3e19ab9e260f0d76eb18; main SEC merge 6fd46cd79b0bb1c26a269321220e07b74f563f34. Existing strict release mode retained; new expected release SHA gate added. Exact candidate CI and independent review required before deploying. No live certification implied.
