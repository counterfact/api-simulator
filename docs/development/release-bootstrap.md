# Release bootstrap

`yarn release:preflight` performs a frozen install under Node 24 with npm
11.5.1 or newer, then runs package boundaries, exact tarball closures, and
registry-aware npm packaging dry runs for every public workspace before
checking Changesets status. Unpublished versions use `npm publish --dry-run`.
Versions already present on npm use `npm pack --dry-run`. A registry error
other than a missing package or version fails preflight. An npm maintainer
verifies account permissions and trusted-publisher settings.

## Current release flow

1. A push to `main` runs the Release workflow's prepare job and its preflight.
   When changesets remain, the job creates or updates the Changesets version
   pull request. Review that version diff before merging it.
2. `yarn release:version` applies Changesets versions and refreshes `yarn.lock`
   with `yarn install --mode skip-build --no-immutable`. The version pull request
   must contain the matching manifests and lockfile.
3. When the prepare job reports no remaining changesets, either a push to
   `main` or a manual Release workflow dispatch can run the publish job. A main
   push after the version pull request merges therefore publishes the merged
   versions automatically. Manual dispatch is the retry/recovery path; there
   is no `publish` checkbox or dispatch input.
4. The publish job uses the `npm-publish` environment, installs the frozen
   dependency tree, rebuilds the artifacts, and publishes with GitHub OIDC and
   npm provenance. Lifecycle scripts stay disabled during publication so the
   packages use that release build. Environment approval requirements depend
   on protection rules configured in GitHub; the workflow's environment name
   alone does not establish that a human approval is required.
5. Verify package contents, provenance, and installability on npm before a
   release announcement. Announcement requires separate authorization.

## First release of the client generators

`counterfact` and `@counterfact/generator` already have npm release histories.
The independent `@counterfact/fluent-client-generator` and
`@counterfact/sta-client-generator` need first-publication arrangements.
Before merging the Changesets version PR, coordinate the following with a
maintainer who has publishing rights in the `@counterfact` npm organization.

1. Confirm who will establish both package names and when the required shared
   package versions will be available. npm supports an initial interactive
   public scoped publication and a staged first publication. Staging a new name
   creates a public `0.0.0-stage` placeholder and requires a maintainer's 2FA
   approval for the actual version. Coordinate any staged version with the
   version the release workflow will try to publish.
   [npm organization publishing](https://docs.npmjs.com/creating-and-publishing-an-organization-scoped-package/)
   · [npm staged publishing](https://docs.npmjs.com/staged-publishing/)
2. Once the package settings are available, configure each new trusted
   publisher for organization `counterfact`, repository `api-simulator`,
   workflow filename `release.yaml`, and environment `npm-publish`. Enable
   direct `npm publish` for the current Changesets workflow. A new connection
   expires unless a trusted publication succeeds within two days. Verify the
   publisher settings on the existing packages in the release plan as well.
   [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
3. Review the GitHub environment's protection policy with the release owner.
   The version PR merge can trigger publication, so schedule that merge after
   the first-publication plan and approval requirements are settled.
