# Changelog

## Unreleased (to be 1.0.0-alpha.16)

### Added

- **`client.fields.visibleColumns`: the columns a grid shows for an asset
  type in a set of projects.** `client.fields.visibleColumns(["Story"],
  ["Scope:1001"])` reads `api/visibleColumns` and answers a map from type
  to its columns, each a `VisibleColumn`: `name`, the localized `heading`
  and its `headingToken`, `shortHeading`, the `attributes` (paths) to
  select to fill it, and `isSortable`, `isFilterable`, `isEditable`,
  `isRequired`, `isCustom`, named as the endpoint names them. A global
  type (Member) takes no scope; for any other the server refuses a
  request without one, and the refusal is thrown, never answered empty.
  The endpoint is new in the product: an instance on an older release
  does not have it. Also at `@versionone/agility-sdk/wire` as
  `fields.visibleColumns`. New example: `examples/14-visible-columns.ts`.
  *Migration:* none.

### Fixed

- **`client.validValues.query` answers a query the server accepts for a
  relation whose rule says "not this asset" about another kind of
  asset.** For a story's `AffectedByDefects` the rule is "defects in the
  story's project, and not this asset". The SDK put the story's OID in
  an `ID!=` term on a read of defects, and the server refuses to compare
  a defect's ID with a story's OID (`Wrong OID AssetType`), so the query
  failed when read. Such a term can exclude nothing; it is now left out
  when the asset could not be a row of the related type, and kept when
  it could (a defect's `AffectedPrimaryWorkitems`, an epic's `Super`).
  The server's own valid-values endpoint answers no assets at all for
  this relation, so here the SDK's answer and the endpoint's differ on
  purpose.
  *Migration:* none; a consumer that caught this failure can stop.

## 1.0.0-alpha.15

### Added

- **`client.validValues.query`: the assets a relation may point to, as a
  query to page and search.** For a relation that is not to a list type
  (Owners, Team, Timebox, Super, Parent, a custom relation),
  `client.validValues.query({ asset, attribute })` or
  `({ type, scope, context?, attribute })` answers `{ from, filter, with }`:
  the related type and the filter the product's own pickers apply, with
  the asset's values filled in. Spread it into `client.queryPage` with a
  select, a `find` and a page. The server's valid-values endpoint cannot
  be paged, which is why `client.lists` refuses these relations; its
  refusal now names this call. The rule is read from the instance's
  metamodel, once per relation, and the integration tier compares the
  answer with the server's endpoint relation by relation. A rule that
  needs something the call was not given (a new task's `Parent`) is a
  `UsageError` naming it. `FakeAgilityClient.onValidValuesQuery` scripts
  the answer and `validValuesAsked` records what was asked. New example:
  `examples/13-relation-values.ts`.
  *Migration:* none. A consumer that built this filter by hand can
  replace it with the call.

### Changed

- `client.lists` refusing a relation that is not to a list type now says
  to ask `client.validValues.query`, where it said `client.query`. Only
  the message changed.

## 1.0.0-alpha.14

### Fixed

- **`client.fields.describe` answers the scope's scheme on its first
  call.** On a client that had not yet loaded the Scope type, the first
  `describe(type, scope)` answered `scheme: undefined`, `important: []`
  and `requiredAtClose: false` whatever the scope's scheme said; a
  second call, or any earlier read of a Scope, got it right. It now
  loads the types its scheme query needs before reading the answer.
  *Migration:* none; a `client.schema.load("Scope")` added before the
  call as a workaround can be removed.
- **`client.deleted` and `client.history` through a base type spell
  dates the same on their first call.** A read of `PrimaryWorkitem` (or
  any base type) answers rows of its subtypes, and a row's dates are
  spelled by its own type. On a client that had not yet loaded those
  subtypes, a date rest-1 writes as the day alone (`2011-09-14`, a
  midnight) was left that way instead of `2011-09-14T00:00:00.000`;
  once the types were loaded the same read answered the full spelling.
  The read now loads the types of the rows that came back before
  spelling them. Only midnights differed, and only through a base type.
  *Migration:* none. A custom `lookup` handed to the rest-1 wire module
  may implement `ensureFor` to get the same; without it nothing changes.

## 1.0.0-alpha.13

### Breaking

- **A 403 that carries a `WWW-Authenticate` challenge is an auth
  failure, and a custom transport must pass the response's headers to
  say so.** `apiErrorFromResponse(status, body, headers)` takes the
  headers as an optional third argument (a `Headers`, anything with
  `get(name)`, or a plain record). With them, a 403 that challenges is
  `kind: "auth"`, like a 401: it is what an ended session answers to a
  request sent with `X-Requested-With: XMLHttpRequest`. A 403 without a
  challenge, or with no headers given, is `kind: "forbidden"` as before.
  - The built-in transport passes them, so nothing changes in how you
    call it: `onUnauthorized` now runs for such a 403 by default
    ("retry" and "retry-write" as for a 401), `explain` gives the
    sign-in sentence instead of "not allowed", and the hook's context
    has `headers`.
  - `unauthorizedStatuses` now lists statuses that call the hook in
    addition to those two (a 401; a challenged 403), which always do. A
    consumer that set `[401, 403]` loses nothing: a 403 without a
    challenge still reaches its hook. But the list was the whole rule
    before, and no longer is: a 401 calls the hook even when the list
    leaves 401 out (`[403]`, or `[]`). Migration: `unauthorizedStatuses`
    now adds to a 401 and a challenged 403; to stop the hook for those,
    do not supply it.
  - `transportConformance` has the case, and a control. Migration for a
    custom transport: where it builds a refusal, pass the response's
    headers as the third argument, e.g. with axios
    `apiErrorFromResponse(response.status, response.data,
    response.headers)`. A transport that does not is told so by the
    suite and keeps calling a challenged 403 "forbidden".
  - What this rests on, from a consumer's checks on one product release
    with OIDC sign-in: every 401 and 403 seen carried the challenge and
    was a session problem (missing, invalid, expired), and a genuine
    permission denial was never a 401 or a 403 (next entry). It could
    not be reproduced where this SDK's live tier runs, where every
    request is authenticated as an administrator. Not checked:
    administration endpoints that might answer 403 for rights, other
    releases, other ways of signing in. So a hook that prompts a person
    should still check that the session is gone before it prompts.

- **`client.lists` rows are translated like any other row.** The
  endpoint sends every value as a string, and alpha.12 passed that on:
  a status's `Order` was `"115"` from `client.lists` and `115` from
  `client.query`. Now a number is a number, a Boolean a Boolean and a
  relation a Ref or `null`, by the list type's schema (spec 000 §2: one
  shape for a row on every read). A multi-value relation can no longer
  be selected (it never arrived in a readable form); a date is still
  refused. Migration: drop a `Number(row.Order)` or a comparison with
  `"True"`; a sort on `Order` now sorts numbers.
- **`/wire`'s `validValues` takes `sort` as one attribute name**, not a
  list: the endpoint sorts by one attribute, ascending, and ignores
  without an error a name the list type does not have. Migration:
  `sort: "Order"` in place of `sort: ["Order"]`.

### Fixed

- **What `client.lists` documents was wrong in three places**, now
  corrected in the README, the doc comments and the module headers, and
  each proved against an instance:
  - A team's own values replace the scheme's for **any** list the team
    owns values of, not for Status only. alpha.12 said "for Status
    only", which was true of the fixture and not of the rule.
  - "The project's scheme decides" holds for work items, issues,
    requests, goals, strategic themes, retrospectives, environments,
    regression tests and regression plans. For members, budgets,
    projects, iterations, change sets, attachments and build runs every
    active value is valid, with no scheme involved.
  - The team step exists only on an instance with team workspaces
    enabled.
  - What a write enforces is narrower than alpha.12 implied, and is now
    stated and tested: only the Status of a story or defect, and only
    against its team. Any other list value, an inactive status and a
    status outside the scheme are accepted. Moving a story or defect to
    another project or team clears a status that is not valid there,
    without a failure, unless the same write sets one. A team's
    workflow rules can still refuse a status the list offers. This is
    what one release does, not a contract: the product has added
    enforcement over time, so follow the list and do not rely on a
    value outside it being accepted.
- **An empty answer could be the server giving up.** When the server
  cannot work out its rule for lack of context it answers no values and
  no error. `client.lists` always sends the project; for a new
  regression suite, whose rule goes through its regression plan, it now
  refuses the call without `context: { RegressionPlan }` instead of
  answering `[]`.
- **A list type is told from its own definition.** alpha.12 walked up
  the type's ancestors (`StoryStatus`, then `Status`) to reach `List`,
  which cost a type load and made a test serving captured meta.v1 types
  serve `Status` too. Each inherited attribute already names the
  ancestor that defines it, so the list type's own definition is
  enough; nothing above it is loaded. (alpha.12's notes also named
  `List` among the types loaded; it never was.)

### Added

- `client.lists`: `context` on the type-and-scope form (any attribute
  of the asset to be), and `team: null` on the asset form (as if the
  asset were on no team).
- The requests for several attributes, and the type loads before them,
  go out together instead of one after another, as on every other read.

### Changed

- **A write the member has no right to make is said so, to a person, on
  both write paths.** On the same release it was never a 403: api/asset
  reports it per command inside a 200 (`Violation'Security'Story`), and
  rest-1 answers a 400 whose first exception is that violation.
  - rest-1's 400 is now `kind: "forbidden"`, worded by the violation; it
    was `kind: "invalid"` with the message "Bad Request". A branch on
    `kind === "invalid"` no longer sees it.
  - `client.explain` says "Agility refused: this member is not allowed
    to do that." (audience "user") for both, with the asset type's label
    in `typeLabel`; it said "Refused (security)." to a developer for the
    command failure and echoed "Bad Request" for rest-1. `outcome` is
    `"notApplied"` for both, as before.
- **The advice on `X-Requested-With` for a cookie-session browser app
  was wrong and is replaced.** `createFetchTransport`'s comment on `credentials` said to
  send `X-Requested-With: XMLHttpRequest` "so the server answers 401
  rather than a login page". A browser-app consumer ended a real
  session (one product release, OIDC sign-in) and saw the opposite
  effect: without the header a 401, with it a 403, both with the same
  `WWW-Authenticate: Bearer` challenge and body, neither a redirect.
  Since `onUnauthorized` runs for `unauthorizedStatuses`, default
  `[401]`, an app that followed the advice never had its hook called
  when a session ended. With the entry under Breaking above, the
  built-in transport now calls the hook for that 403 without any
  configuration, so there is nothing to migrate for it; the transport
  never sends the header by itself. A write refused with that 403 was
  not applied and landed once when replayed, so what is known about
  `"retry-write"` extends to it. Not checked: other releases and other
  ways of signing in.

## 1.0.0-alpha.12

### Breaking

- **A config object with a key its factory does not know is refused.**
  `new AgilityApiClient(config, options)`, `createFetchTransport(config)`
  and `new FakeAgilityClient(config)` (the fake this package exports
  from `/testing`, not a test double of your own that happens to share
  the name) each throw a `UsageError` at
  construction when the object has a key that is not one of theirs. The
  message names the key or keys, suggests the nearest known key when one
  looks like a typo (`"retrys" (did you mean "retries"?)`), lists the
  keys the factory takes, and never repeats a value. Until now such a
  key was ignored without a word, which a TypeScript caller is told at
  compile time and a JavaScript or JSDoc-checked caller never was: a
  consumer's `fetchImpl` on the client's config did nothing for several
  releases. A key is refused whatever its value, `undefined` included
  (the name is the mistake); a known key may still be `undefined`.
  Migration: read each `new AgilityApiClient(…)`,
  `createFetchTransport(…)` and `new FakeAgilityClient(…)` in your code
  and remove or correct any key the README does not list for it. The two
  most likely: an option in the wrong object (`transport` and `types` go
  in the client's second argument; `onError` is the client's, not the
  transport's), and a config object shared between the client and
  something else that added its own keys to it (pass the client its own
  object).

### Fixed

- **A built-in transport handed to a client was wrapped in the resend
  and timeout rules a second time**, so a read that failed with a 5xx,
  a 429 or a lost connection was sent four times instead of two
  (`new AgilityApiClient(config, { transport: createFetchTransport(…)
  })`, the way to give the client a `fetch` of your own until now; a
  CLI consumer finding, present since alpha.5). The transport
  `createFetchTransport` returns now says that it applies both rules
  itself, and the client adds neither. Its own `retries` and `timeoutMs`
  are then the ones that count: set them on `createFetchTransport`, not
  on the client. Migration: nothing, unless you counted on four sends.
  A wrapper of your own around the built-in transport is a custom
  transport and gets the client's rules around it; make the inner one
  with `retries: 0, timeoutMs: 0` to have each rule once.

### Changed

- **More is known about `"retry-write"`** (no behaviour change). A
  browser-app consumer checked the case that matters most to a browser:
  a credential that had been valid and expired. On one product release
  an api/asset batch of creates and a rest-1 attribute write were each
  answered 401 and not applied, and a query.v1 read got the same 401;
  no 403 and no redirect was seen. The doc comment, spec 000 and example
  09 now say so. Still not checked: a 403, other releases, other ways of
  signing in. The same check showed that a 401 can carry a body
  (`{"error":"Unauthorized"}`, or rest-1's `{"_type":"Error", …}`) or
  none; all three are `kind: "auth"`, and `transportConformance` now has
  each as a case.

### Added

- `fetchImpl` in the client's config: the `fetch` the built-in transport
  calls (a proxy-aware one, a recording one in a test), so a caller no
  longer has to build the transport to supply it. It was accepted and
  silently ignored by a JavaScript caller before.

- **`client.lists`: the values a list-typed attribute may take, and the
  one a name means.** For Status, Priority, Source, Category and any
  other relation to a list type, over the server's api/ValidValues, as
  the product's own pickers ask it.
  - `client.lists.values({ asset, attributes, select? })` for an existing
    asset, or `{ type, scope, team?, attributes }` for one not created
    yet: a map from attribute to rows `{ _oid, Name, …selected }` in the
    list's own order. One request per attribute, one after another;
    nothing is cached.
  - `client.lists.value({ asset | type+scope, attribute, name, match? })`:
    the one value a name means there, matched whole, ignoring case and
    surrounding space; `name` may be an OID, which is checked to be among
    the valid values; `match: "prefix"` also accepts the start of the
    name or of a word in it when no name matches whole. No match is an
    `ApiError` coded `NO_SUCH_VALUE`, several is `AMBIGUOUS_VALUE` (both
    `kind: "invalid"`), each with the candidates as rows in
    `details.values`.
  - What decides, proved live on fixtures: the scope's scheme (only the
    values selected in it); a team that owns statuses replaces the
    scheme's statuses with its own, and `{ asset }` alone applies that;
    a team that owns none changes nothing; an inactive value is left
    out; there is no "none" entry; a base type (`PrimaryWorkitem`) is
    accepted.
  - The server enforces less on a write than this list says: it refuses
    a status outside a team's process, and accepts one the scope's
    scheme does not select. Resolve a name with `lists.value` before
    writing it.
  - Only relations to a list type. The endpoint takes no page and no
    filter and answers any attribute whole, so `Owners`, `Team`,
    `Timebox` and the like are a `UsageError` before anything is sent,
    naming the bounded read to use (`client.query` on the related type
    with a filter and a page). An attribute the type does not have, a
    date in `select` (the endpoint writes dates in the server's culture
    format) and a path in `select` are refused the same way.
  - Telling a list from another relation walks the related type's
    ancestors to `List` (for Status: `StoryStatus`, `Status`, `List`), so
    a cold schema cache pays up to two more type loads. A type in that
    chain that cannot be loaded is an `ApiError` coded `NOT_FOUND` naming
    it, never "not a list type" (a test that serves captured meta.v1
    types needs those two as well).
  - No fallback: on an instance without the endpoint the call fails as
    the server's 404, never as an empty list. From which product release
    the endpoint exists is not established here.
- `client.fields.describe(type, scope)` answers `lists` as well: which
  of the required, visible and important attributes are list-typed, and
  the list type of each (`{ Status: "StoryStatus" }`). A consumer that
  compares the whole answer with `toEqual` adds the key.
- `/wire`: `validValues.forAsset` and `validValues.forNew`, the endpoint
  as it is, unbounded; its header says what care that needs. `/services`:
  `lists`.
- `/testing`: `fake.onValues({ Status: rows })` scripts the valid values
  by attribute (rows, a function of what was asked, or an Error), and
  `fake.valuesAsked` records each request. Name matching and the two
  errors are the client's own on the fake. Without a `metamodel` the
  fake does not know what an attribute nobody scripted is and says so
  in its own words; to test what the client refuses (`Owners`), give
  the fake a metamodel.
- `examples/12-list-values.ts`.

## 1.0.0-alpha.11

### Breaking

- **A request that timed out is no longer sent again, a read included.**
  Since alpha.5 an idempotent request (a GET, a query.v1 read, a guarded
  batch) that timed out was sent once more. A timeout ends the client's
  wait; it does not stop the work on the server. A slow query was
  therefore run twice while the first might still be running, and the
  caller waited two timeouts. Now nothing is resent after a timeout,
  whoever gave up: the client (`TIMEOUT`), the server (a 408) or a
  gateway (a 504), or the server's own SQL execution timeout
  (`SERVER_TIMEOUT`, under Added). A lost connection, a 429 and any other 5xx are resent
  once as before. `client.pages` and `client.all` stop at the first
  timeout. `TIMEOUT` is still `kind: "transient"` (the same request may
  work later): the kind says what the failure is, and the resend rule is
  narrower than the kind. Migration: nothing, unless you relied on the
  second attempt; a caller that wants one resends in its own code,
  knowing a costly request may then run twice. Applies to the built-in
  transport and to a custom one alike.

- **A guarded write is no longer sent again automatically.** Since
  alpha.5 a guarded batch with no creates (`client.sendGuarded`,
  `batch.run` with `guard: true`) was marked idempotent and sent once
  more after a lost connection or a 5xx. A second send harms no data: it
  matches nothing, because the first advanced the Moment. But "matched
  nothing" is how a conflict is reported, so when the first send had
  landed and only its answer was lost, the caller was told that someone
  else changed the asset and nothing was applied, about its own change.
  Now no write is ever resent. A guarded write that gets no answer
  rejects like any write, `error.request.idempotent` is `false`, and
  `explain` says "Agility did not confirm the change. It may or may not
  have been made: check before trying again." with `outcome:
  "unknown"`. Migration: on that error, read the asset again; you see
  your change or you do not, and the guard makes sending it again safe.
  The same holds for the unauthorized hook: `retryable` is now false
  for a guarded write, so "retry" does not resend it after a 401 and
  "retry-write" does, as for a plain write. `retryable: false` does not
  mean a guarded write cannot be resumed after signing in again; it
  means "retry-write" is the answer that resumes it.
- **`SendOptions.idempotent` is removed from `/wire`'s `assetApi.send`.**
  It let a caller mark a batch safe to resend; no write is resent now,
  so nothing can be marked. Migration: delete the option from the call.
  A caller that guarded a batch itself and relied on the resend catches
  the error instead, reads the assets again and decides; sending the
  same guarded batch a second time is still harmless to the data, and
  an asset it does not list as modified was either changed by someone
  else or by the first send.

### Changed

- **What is known about `"retry-write"`** (the unauthorized hook's
  answer that resends a write, added in alpha.8 as the consumer's own
  assertion that a refusal means nothing ran). The premise has now been
  checked once, by a browser-app consumer, on one product release: an
  api/asset create sent with no session, and one with an invalid
  session, were each answered 401 with an empty body before any command
  ran, and nothing was created. Not checked: a session that was valid
  and has expired, a 403, rest-1. The doc comment, spec 000 and example
  09 say this in place of "cannot be verified"; beyond that case it is
  still the consumer's assertion. No behaviour changes.
- **`client.explain` no longer tells a person to try again after a write
  that got no answer.** For any `transient` error it said "Agility could
  not be reached, or is busy. The same request may work in a moment.",
  which for a write whose fate is unknown is how a duplicate gets made.
  Now: a write with no answer, a timeout or a 5xx is "Agility did not
  confirm the change. It may or may not have been made: check before
  trying again."; a read that timed out is "Agility
  did not answer in time. The request may still be running: wait before
  trying again."; a 429 is "Agility is busy. The same request may work in
  a moment."; an error that does not say what was asked is "Agility could
  not be reached, or is busy."; a read the server itself gave up on
  (`SERVER_TIMEOUT`) is "Agility gave up on this request: it takes more
  work than the server allows. Sending it again will cost the same. Ask
  for less: a smaller page, fewer selected paths, a tighter filter.".
  Migration: a test that asserts the old
  sentence for a write; a consumer that offers a retry button should
  decide on `retrySafe` (below).

### Added

- **A server-side SQL execution timeout, as an instance answers it, has
  its own code: `SERVER_TIMEOUT`.** The server gives up on a request
  that takes longer than it allows and answers an error document whose
  `exceptions` hold a `SqlException` beginning "Execution Timeout
  Expired" and a `Win32Exception` "The wait operation timed out". It
  used to surface as a bare "Server Error" and, being a 5xx, a read was
  sent again: the same cost, twice. Now it is told by the exception's
  type and the start of its message, whatever the status: `code:
  "SERVER_TIMEOUT"`, `kind: "transient"`, the exception's words as the
  message, the whole document in `details`, never resent, and explained
  as above. Recognised in `apiErrorFromResponse`, so a custom transport
  that builds its errors there has it too, and `transportConformance`
  now checks that a refusal carries the code `apiErrorFromResponse`
  gives it. Migration: nothing for the built-in transport; a custom
  transport that builds refusals by hand calls `apiErrorFromResponse(
  status, body)` instead. Proved by unit tests with the document as an
  instance sent it, through query.v1, api/asset and rest-1; it has not
  been provoked live (that would mean running a query that costly), the
  status it arrives with is not known, and whether api/asset reports it
  in this shape or in its own `Exceptions` list is not confirmed (both
  are recognised).
- `Explanation.retrySafe`: `true` when sending the same request again is
  safe (a read, anything refused with a 429), `false`
  for a write that got no answer or a server failure and for a read the
  server gave up on (the same request would cost and fail the same),
  `null` when the server answered and said why, or when it cannot be
  told. It answers "may the same request be sent again as it is?" and
  nothing more.
- `Explanation.outcome`: is it known whether the change was made?
  `"unknown"` for a write that got no confirmation (no answer, a
  timeout of the client's or the server's, a cancelled wait, a 5xx, an
  unreadable answer): look before acting. `"notApplied"` where the
  server answered a refusal before doing the work: a 4xx (a 429
  included) in answer to a write, a guarded write that met a conflict,
  and each failed command when a batch's failures are explained (that
  command alone: the others are in the Outcome). `null` for a read and
  for an error that does not say what was asked. With
  `retrySafe` these are the two questions a consumer has after a
  failure, as two fields: `retrySafe: false` covers both a write whose
  fate is unknown (`outcome: "unknown"`) and a read that will fail the
  same way again (`outcome: null`), which call for opposite actions.
- `ApiError.request`: `{ method, path, idempotent }`, stamped by the
  client on every error it lets out, with any transport. Never the body
  or headers. Absent on an error from a `/wire` or `/services` function
  used on a transport no client wrapped; such an error is explained with
  the cautious sentence and `retrySafe: null`.

## 1.0.0-alpha.10

### Breaking (for a consumer with its own `Transport`)

- **`timeoutMs` is the client's rule with any transport.** It was a timer
  inside the built-in fetch transport only; with a custom transport the
  client timed nothing, and a transport's own timeout was resent only if
  it happened to report itself as an `ApiError` coded `TIMEOUT`. Now each
  attempt has `timeoutMs` (default 60000) whatever the transport: at the
  deadline the request rejects with `TIMEOUT` (transient, so an
  idempotent request is sent once more), whether or not the transport
  lets go. The transport is handed a `signal` that fires at the deadline
  and when the caller aborts; honouring `signal`, which the conformance
  suite already checks, is all a transport owes. A request the client has
  stopped waiting for is abandoned: what its transport answers or throws
  later is discarded. A timed-out write may still have been applied, and
  is not resent.
  What changes for you: requests through your transport now time out at
  60 seconds by default where they waited for your HTTP client alone. A
  transport with a shorter timeout of its own is unaffected (it rejects
  first, with its own error). A transport over an HTTP client with no
  timeout configured, or with a longer one, such as an axios instance
  left at its default of none, now gets one. Migration: nothing, if 60
  seconds per attempt suits you; `timeoutMs: <ms>` on the client to
  choose; `timeoutMs: 0` for no client timeout, leaving your transport
  to decide. **Set `timeoutMs: 0` if your transport waits for a person
  inside `request`** (an HTTP client that shows a sign-in prompt and
  replays the request when the user is back): the deadline cannot tell
  that from a slow network, and the replay would carry a signal that has
  already fired. The built-in transport's `onUnauthorized` hook runs
  outside the deadline. The signal your transport receives is now the attempt's own
  and not the object the caller passed, so compare by `aborted`, not by
  identity. Code in a transport that maps its client's timeout error to
  `TIMEOUT` is no longer needed for resends. (a browser-app consumer.)

### Changed

- The built-in fetch transport uses the same deadline: `timeoutMs: 0`
  now means no timeout there too, and a response whose headers arrive in
  time but whose body does not is a `TIMEOUT` (it surfaced as the
  runtime's own abort error).

### Fixed

- `FakeAgilityClient`: a search naming a family by its abstract type
  (`types: ["Workitem"]`) is expanded to the concrete types in the
  request the fake records, as against a server. Without a metamodel the
  fake treated the family as one concrete type. Rows and `fake.searched`
  were already right.

### Repository

- `examples/11-axios-transport.ts`: a `Transport` over an axios instance
  and the adapter that runs `transportConformance` against it. axios is a
  dev dependency of the repository for that example alone; the package
  still depends on nothing. (a browser-app consumer.)
  With this release it leaves timing to the client: it no longer maps
  axios's own timeout to `TIMEOUT`.

## 1.0.0-alpha.9

### Breaking

- **`client.data.list` is removed, and `client.data` with it.** Its uses
  have named calls. Migration:
  - a text search across asset types → `client.search(text, { types, … })`
    (below);
  - a search within one type or family, or any other list →
    `client.query` / `client.queryPage` (with `find` and `findin` for a
    search);
  - deleted assets → `client.deleted(type, params)`;
  - rest-1's list itself, for a caller that wants the endpoint:
    `import { rest1 } from "@versionone/agility-sdk/wire"` and
    `rest1.list(client.transport, type, params)`, unchanged.
- **A Ref is `{ _oid }` on every read; rest-1's unasked display columns
  are dropped, no longer put on the Ref.** `client.history`,
  `client.template`, `client.deleted`, `client.search` and `rest1.list` /
  `rest1.get` from `/wire` used to answer `Owners: [{ _oid, Name,
  Nickname }]` for a selected relation, because rest-1 sends those columns
  beside it; the query endpoints never did, so the same select gave two
  rows. Migration: select the path you read (`"Owners.Name"`,
  `"Status.Name"`, `"Scope.Name"`) and read it at `row["Owners.Name"]` (an
  array parallel to `row.Owners` for a multi-value relation). Nothing
  errors if you do not: `ref.Name` is simply undefined, so search your
  code for a name read off a relation. A read with no select at all (a
  template) keeps every column the server sent, each under its own key
  (`template["Scope.Name"]`), and its Refs are bare too. (a CLI consumer.)
- **A date has one spelling on every read**: `"2026-09-06T13:52:51.903"`,
  three decimals, with a `Z` on a UTC attribute: the standard's date-time
  format, which `new Date(value)` reads in any engine. The endpoints
  differ, and rows used to carry whichever spelling the endpoint behind
  the call used: `query` and `get` answered seven decimals
  (`"…51.9030000"`), `queryPage` dropped trailing zeros (`"…51.903"`,
  `"…14.6"`), and `history`, `template` and the rest-1 reads answered
  three decimals and a midnight as the date alone (`"2011-09-20"`). So
  this changes the default read path too. The SDK cuts to the
  millisecond, by design: the server's stored resolution is about three
  milliseconds (in a live sample of 400 timestamps, every digit past the
  third was zero and the third was only ever 0, 3 or 7), so nothing
  observed is lost; if an instance ever carries finer digits they are
  dropped. Migration: code that compares date strings against stored
  ones, or slices them by position, should parse them (`new Date(value)`,
  now portable), take the day with `value.slice(0, 10)`, or expect the
  one spelling; a consumer's own normalising of fractions can go.
  `rest1.list` / `get` / `history` / `template` from `/wire` spell dates
  this way when given `{ lookup: client.schema }`, and as rest-1 sent
  them without. (a CLI consumer and a browser-app consumer.)
- **A read with an empty `find` throws a `UsageError`** (`kind: "usage"`,
  nothing is sent), on `query`, `queries`, `queryPage`, `pages`, `all` and
  `deleted`. It used to answer no rows, because that is what the server
  answers to a search for nothing, and no rows read as "nothing matches".
  Migration: when the search box is empty, leave `find` out of the query
  (or do not send the read).

### Changed

- **`client.explain`: a rule the instance has no sentence for is for a
  developer, not a user.** Its explanation is the rule's name spelled out
  ("Refused (asset cannot inactivate closed)."), which is a name and not a
  sentence written for a person, and can read as the opposite of what
  happened ("Refused (message must not be sent)." is said of a message
  that was). `audience` is now `"developer"` for these; the sentence,
  `rule` and `echoed: false` are unchanged. Migration: none if you show
  only `audience: "user"` sentences; such a failure now gets your own
  wording.

### Added

- **`client.search(text, { types, select?, findin?, filter?, where?,
  with?, sort?, page })`**: text search across asset types, answered as
  `{ rows, total, more }`: one page of mixed rows in one server-side
  order. `types` is required: concrete types, or a family by its
  abstract type (`"Workitem"`). `select` and `findin` take plain attribute
  names, and each row has every selected key under that name: its value
  if the row's type defines the attribute, `null` if not, so a Story and a
  Request both have `Number`, and a name none of the searched types has
  is `null` on every row (only a name that is no attribute of anything is
  refused). Nothing type-qualified is written or read
  in a select; `filter` is sent as written and may be type-qualified,
  since a condition across types has no plain spelling.
  A consumer that built this from `client.data.list("BaseAsset", …)` with
  one `<Type>.Number` select per type replaces it with one call.
  (a CLI consumer and a chat-bot consumer.)
- **`client.deleted(type, params)`**: deleted assets of a type, as
  `{ rows, total, more }`.
- `FakeAgilityClient.onSearch(rows)` and `fake.searched`, to test code
  that searches, through the fake or through a client built on
  `fake.transport`.
- The subpaths' types resolve under TypeScript's `moduleResolution:
  "node"` (node10), which ignores `exports`: `package.json` has a
  `typesVersions` entry for `/wire`, `/services` and `/testing`. A
  consumer's ambient `declare module` bridge for them can go.
  (a browser-app consumer.)
- `@versionone/agility-sdk/services` has `search`. The root exports the
  types `SearchOptions`, `SearchResult`, `SearchRow`.

### Documented

- README, "Searching": a search within one type or family is
  `client.query` with `find` and `findin`; across types it is
  `client.search`. The server's matching rules are stated (every word,
  whole words, stemming, `*`, the few seconds the text index trails a
  write), each proved by a live test.

### Repository

- The repository has runnable examples, one per task, in `examples/`
  (they are not in the published package). They are compiled by
  `npm run typecheck` and run by the integration tier.

## 1.0.0-alpha.8 — the last breaking batch before 1.0

Each entry has the line a consumer follows to migrate.

### Breaking

- **Writes are on the client itself**: `client.assets.send` →
  `client.send`; `client.assets.preview` → `client.preview`;
  `client.assets.sendGuarded` → `client.sendGuarded`. `client.assets` is
  gone. Migration: delete `.assets`.
- **The wire modules are at `@versionone/agility-sdk/wire` only.** The
  root no longer exports `assetApi`, `queryV1`, `rest1`, `meta`, `loc2`,
  `attachment`, `fields`, `select`, nor the endpoints' envelope types
  (`AssetApiResponse`, `AssetDocument`, `AssetsDocument`, `RowContext`,
  `ReadOptions`). Migration: `import { assetApi } from
  "@versionone/agility-sdk/wire"`. What a caller writes and reads stays
  on the root: `QueryBody`, `Command`, `CreateBody`, `UpdateBody`,
  `ExecuteBody`, `Outcome`, `CommandFailureDetail`, `Violation`,
  `CommandFailureError`, `parseViolation`, `normalizeQuery`.
- **The aliases deprecated in alpha.3 are removed**:
  - `client.queryV1.query` / `.queries` → `client.query` /
    `client.queries`
  - `client.assets.query` / `.queries` → `client.query` /
    `client.queries`, or `client.queryPage` for a total
  - `client.attachments.url`, `client.embeddedImages.url` →
    `client.urls.attachment`, `client.urls.embeddedImage`
  - rest-1 `sel` / `where` on `client.data.list` and `history` →
    `select` / `filter`
  - `new AgilityApiClient(config, transport)` → `new
    AgilityApiClient(config, { transport })`
- **A read's `page` is required by the type.** `client.query`,
  `queries`, `queryPage`, `pages` and `all` take a `Query` (a `QueryBody`
  with its page), so an unpaged read no longer compiles; it threw a
  `UsageError` at run time before, and still does for a caller the types
  do not reach — now before any request, a schema load included.
  Migration: add `page: { size, start }`; a variable typed `QueryBody`
  that is passed to a read becomes `Query`. A sub-select stays a
  `QueryBody`.
- **`needTotal` is no longer a key of `QueryBody`.** `client.queryPage`
  is how a total is asked for. Migration: remove the key; call
  `queryPage`.
- **One way to hand the client its types**: `ClientOptions.metamodel` and
  `ClientOptions.schema` are gone; `types` (a `TypeCache`) stays.
  Migration: `{ metamodel }` → `{ types: TypeCache.fromMetamodel(metamodel)
  }`; `{ schema }` → `{ types: schema.cache }`.
- **Error codes are spelled one way**: `code: "CommandFailure"` →
  `"COMMAND_FAILURE"`. `kind` (`"commandFailure"`) is unchanged and is
  what to branch on. Migration: a comparison with the old code string
  changes; one on `kind` or `instanceof CommandFailureError` does not.

- **The guard compares Moments, and a conflict is said out loud.**
  `sendGuarded` and `batch.run` guard each asset on its `Moment` together
  with `RetireDateUTC=''` (an exact compare-and-set; the evidence is on
  issue #51), where they compared a `ChangeDate` literal. What changes for
  a caller:
  - `sendGuarded`'s result is flat: the `Outcome`'s own fields
    (`created`, `modified`, `operated`, `failures`, `queryResults`,
    `requestId`) plus `touched`, `conflicts` and `details`. Migration:
    `res.outcome.modified` → `res.modified`; `res.skipped` →
    `res.conflicts`; `res.projected` / `res.sent` / `res.stamps` →
    `res.details.projected` / `.sent` / `.stamps`.
  - `conflicts` holds only the assets whose command matched nothing
    (changed since they were read, or gone). An asset whose command
    failed is in `failures` and no longer also listed as skipped; a
    command that matched and changed no value is a success.
  - With `throwOnFailure`, a conflict throws a `ConflictError` (`kind:
    "conflict"`, code `CONFLICT`) carrying the result. Migration: a
    caller that passes `throwOnFailure` and wants conflicts returned
    catches it, or stops passing the option.
  - Stamps are Moments (digits), not timestamps: `details.stamps`,
    `Receipt.stamps`, `Receipt.after`, and `was` / `now` in
    `batch.reversible`'s `drifted`. For a readable time use
    `Receipt.changedAt[oid]`, `before[oid].ChangeDate`, and
    `drifted[i].wasChangedAt` / `nowChangedAt`.
- **`batch.run` takes `guard: true | false` and has no default** (it
  defaulted to true). Migration: `client.batch.run(commands)` →
  `client.batch.run(commands, { guard: true })`.
- **Receipts are `receipt: 2`**: `skipped` → `conflicts`; new `stamps`,
  `changedAt` and `stopped`; and the assets a receipt names are rows,
  like every other asset the SDK answers: in `created` and `touched`,
  `oid` → `_oid`, `type` → `AssetType`, `number` → `Number`, `name` →
  `Name` (`touched` gains `AssetType`); in `names[oid]`, `number` →
  `Number`, `name` → `Name`. **A stored `receipt: 1` cannot be checked
  for drift**: `batch.reversible` throws a `ReceiptVersionError` (`kind:
  "usage"`, code `RECEIPT_VERSION`) for it. Migration for a holder of old
  receipts: reverse one with `{ force: true }`, which sends its reverse
  without checking whether anyone changed the assets since; or run the
  batch again and keep the new receipt. `isReceipt(value)` tells a
  current receipt from anything else before calling. `batch.reversible`
  now requires the receipt's `receipt` field in what it is given: pass
  the whole receipt, or pick `receipt` along with `reverse`, `after` and
  `changedAt`.
- **An unguardable reason has a `code`** (`aliasedWrite`,
  `bareAliasFrom`, `inlineCreate`, `noMoment`). Migration: branch on
  `reason.code`, not on the words of `reason.reason`.

- **Idempotent requests are resent once with any Transport, not only the
  built-in one.** The rule (a GET, a query.v1 read or a guarded batch
  with no creates is sent once more after a network failure, a timeout,
  a 5xx or a 429; `retries` says how many times, default 1) was the fetch
  transport's; it is now the client's, applied around a custom
  `Transport`. A plain write is never resent, nor a 401 or 403
  (re-authentication is the transport's own business), nor any other 4xx,
  nor an aborted request. **This changes behaviour for a consumer with a
  custom Transport**: its reads start being resent once. Migration:
  nothing, if that is welcome. To keep the old behaviour, pass `retries:
  0` in the client's config. A transport that shows an error to the user
  before it throws (an interceptor's toast) will have shown the first
  failure of a request that then succeeded: either pass `retries: 0` for
  that client, or move the reporting to the client's new `onError`, which
  is told only about a request that finally failed. A custom transport
  that already resends on its own should pass `retries: 0` or stop doing
  so, or a read is tried up to four times.
- **One rule for every row, on every read path**: a relation you select
  is a Ref; a path you select by name is at `row[path]`; nothing arrives
  that you did not select. query.v1 and api/asset rows already followed
  it. On rest-1 (`client.data.list`, `client.history`) the display
  columns the server adds beside a selected relation (`Owners.Name`,
  `Owners.Nickname`) are now on the Refs only; their dotted keys are gone
  from the row unless the path is in `select`. Migration: read
  `row.Owners[i].Name`, or add `"Owners.Name"` to `select` to keep
  `row["Owners.Name"]`. A dotted or type-qualified key with no Ref to
  fold onto is kept as sent.
- **rest-1's other reads are on the client itself**:
  `client.data.history` → `client.history`; `client.data.template` →
  `client.template`; `client.data.operate` → `client.operate`.
  `client.data.get` is gone (`client.get` reads one asset).
  `client.data.list` stays where it is.
- **The services as free functions are at
  `@versionone/agility-sdk/services`**, one namespace per module
  (`guard`, `batch`, `resolve`, `schema`, `attachments`, `fields`). The
  root no longer exports `sendGuarded`, `guard`, `stampsOf`, `touchedBy`,
  `UNGUARDABLE_TYPES`, `runBatch`, `reversible`, `reverseOf`, `snapshot`,
  `describeBatch`, `namesOf`, `INVERSE`, `resolveNumbers`, `resolveRef`,
  `NUMBER_ROOTS`, `RESOLVE_CHUNK`, `importantName`, nor `Schema` as a
  value (its type stays). Migration: `import { guard } from
  "@versionone/agility-sdk/services"` and call `guard.sendGuarded(…)`;
  or use the client's method, which is the same thing. The root keeps
  the client, the model, every error class, `unguardable`, `isReceipt`,
  `isAssetNumber`, `TypeCache` and the helpers below.
- **A refused rest-1 read is a `QUERY_REJECTED`** like a refused
  query.v1 read: `details` is the exceptions (`{ type, message }[]`) and
  `message` their sentences, led by rest-1's own ("Invalid WHERE
  parameter; …"). It was a plain `ApiError` with the whole error document
  as `details`. Migration: a formatter that special-cased rest-1 can
  print `message` for both.
- **Row types**: a sub-select is typed as rows of the related type with
  what it selected (it was typed as bare Refs, which was wrong); a
  selected key is its value or null and never `undefined` (a row has the
  keys that were selected); and a
  single relation is always `| null` on a row, also where the metamodel
  calls it required (the asset it pointed at may be gone). Migration: a
  cast that worked around the old sub-select type can go; code that read
  a required single relation without a null check gets a compile error
  and needs the check.

- **`client.attachments.add` no longer answers `CreateDate` and
  `"CreatedBy.Name"`.** They were always null there (the server's stamps
  are not read back after a create), which in a row read as "this
  attachment has no creator or date". The answer's type is
  `AddedAttachment`, and so is `AttachmentUploadError.attachment`.
  Migration: read them with `client.attachments.info(id)` or from a
  `list`. (a browser app consumer.)
- **A resolved asset is a row**: `client.resolve.numbers` and `ref`
  answer `{ _oid, AssetType, Number, Name, AssetState }`, the names every
  row uses. Migration: `oid` → `_oid`; `type` → `AssetType`; `number` →
  `Number`; `name` → `Name`; `assetState` → `AssetState`.

### Added

- **`ClientConfig.onError(error, request)`**: told about every request
  that finally failed, after any resend, with any Transport. It
  observes: the error is still thrown. For an app-wide toast or a log
  line, without a wrapper Transport.
- **`onUnauthorized` may answer `"retry-write"`**: after
  re-authenticating, send the refused request once more even when it is
  a plain write. Opt-in, and the default is unchanged: a write is never
  resent, and `"retry"` still resends idempotent requests only. By
  answering it the hook asserts that on its server a refusal with one of
  `unauthorizedStatuses` (an expired session) means nothing in the
  request was executed. **The SDK does not and cannot check that**: its
  tests run where every request is authenticated, so this premise is the
  consumer's to hold, for its own server. Honoured once per request.
- **`RequestOptions.reauthorize: false`**: a refusal of that request is
  answered straight away, without calling the transport's
  `onUnauthorized` hook. For the request a hook itself sends to ask
  whether the session is alive, which would otherwise wait on itself.
- `withRetry(transport, retries)`: the resend rule as a function, for a
  caller that uses a Transport without a client.
- **`client.explain(error)`**: an error said to a person. One
  `Explanation` per failed command (from a `CommandFailureError`, an
  `Outcome` or its `failures`), or one for any other error: a short
  `sentence` ("Project is required.") with the instance's own labels for
  the attribute and the asset type, the parts it was made from (`rule`,
  `attribute`, `attributeLabel`, `typeLabel`), and the server's own
  `localized` sentence where it has one. `Resolution'…` failures are read
  too, with the related type they name (`relatedType`,
  `relatedTypeLabel`). `audience` says who the sentence is for —
  `"user"` when it was made for a person and can be shown, `"developer"`
  when it is about the call itself or is the server's raw text — and
  `echoed` is true when nothing was explained, so a caller can explain
  any error and show only what is for a user. A rule the instance has no
  words for is never answered as its bare token. Migration: a consumer's
  own failure patterns and three-tag loc-2 lookups can go.
- **`transportConformance(make)`** from `@versionone/agility-sdk/testing`:
  the SDK's expectations of a `Transport` as a list of named checks,
  runnable against a custom transport with any test runner (path inside
  the base URL, body encodings, response types, `onResponse`, a 304 with
  `acceptNotModified`, errors worded as `apiErrorFromResponse` words
  them, abort and connection failure, `BAD_JSON`). `fetchFrom(server)`
  adapts the suite's stand-in network for a transport built on fetch. The
  SDK's own fetch transport runs it. A new duty of a Transport is from
  now on a new check here and a "Breaking" line. (a browser app consumer
  with an axios transport.)
- `meta.readMetamodelDocument({ ifNoneMatch })` and
  `meta.readAssetTypeDocument(token, { ifNoneMatch })` in
  `@versionone/agility-sdk/wire`: meta.v1's own document form with the
  conditional read, for a caller whose code parses the document.
  (`client.meta` answers the model's `Metamodel` and is unchanged.)
- **`FakeAgilityClient` at the transport's level too**: `new
  FakeAgilityClient({ metamodel })` gives the fake's instance the asset
  types of meta.v1 documents (only the types the code under test
  touches are needed), so a response captured from a server and
  scripted with `onRequest` reads translated, for the fake and for any
  client built on `fake.transport`; and `onList(type, rows)` scripts
  `client.data.list` in the model's shape. `sendGuarded` and `batch.run`
  work on the fake for assets addressed by OID that a row was scripted
  for: it keeps a moment per asset, `fake.touch(oid)` is someone else
  changing it (a conflict for a write stamped earlier, drift for a
  receipt's reverse) and `fake.remove(oid)` is it being deleted. Its
  preview projects a scalar update as the server does (`{ add, remove
  }`), and what a scripted Ref carries stays on it in a rest-1 list. (a
  chat-bot consumer and a CLI consumer, whose tests replay captured
  responses and fake a batch by hand.)
- **`client.resolve.refs(specs)`**: numbers and OID tokens mixed, each
  one read, in two requests at most; what names nothing is `missing`.
- **`Outcome.unmatched`**: the indexes of updates and operations
  addressed to one asset by OID that did nothing and reported nothing,
  because the asset is gone. The server answers such a command with
  success; a caller that checked `operated.length === 0` by hand reads
  this instead. (A command that applied without changing a value, and
  one the server refused, are not in it.) It is filled by `client.send`
  and on the receipt of an unguarded `batch.run`, for aliased commands
  by OID as for bare ones.
- `assetStateKind(value)`: an AssetState name or code as `"open"`
  (Active, and only Active), `"future"` (Future: not begun),
  `"closed"` (Closed), `"template"` (code 200) or `"deleted"`
  (Deleted), each checked against a server, and `"other"` for every
  other state: it does not guess at Dead or a split story.
- The fetch transport calls the global `fetch` as it is at each request
  (it captured it when the transport was made), so a stub installed
  later is used without passing `fetchImpl`.
- A read's explicit row type can be the caller's own: `client.query<Card>(…)`
  needs only `_oid` on `Card`, not the SDK's `Asset`.
- `@versionone/agility-sdk/package.json` resolves, by `require` and by
  `import`: the exports map did not list it, so a tool reading the
  package's version that way was refused.
- `ReadResult.more` on rest-1 reads, as on `queryPage`.
- `toBase64` / `fromBase64` on the root; an inline attachment read also
  answers `base64`, the content as it arrived.
- **`sendGuarded(commands, { moments })`**: guard an asset on the moment
  the caller read earlier (select `Moment` with the row a person is
  shown), so a change made since they saw it is a conflict.
- `Receipt.stopped` says why nothing was sent: `"nothing"`, `"dryRun"` or
  `"declined"`.
- `ErrorKind` gains `"conflict"`.

### Changed

- The guard's blind spot is documented: a change that makes no new
  version of an asset (a child added to it) is invisible to it.
- `FakeAgilityClient.requests` leaves out the client's own unscripted
  meta.v1 type loads: it lists what the code under test asked for.
- The `Ref` type's doc said a dotted path lands on the Ref; it does not.
  A sub-select puts attributes on a Ref; a path selected by name arrives
  under its own key.

## 1.0.0-alpha.7 — what a browser app consumer asked for

One breaking change, to attachments; everything else is additive. Each
entry says what a consumer changes, if anything.

### Breaking

- **An attachment is answered as a row of the Attachment type**, under
  meta.v1's attribute names like every other row, plus `id`. It was the
  one place the SDK had a vocabulary of its own. This holds for
  `client.attachments.list`, `page`, `info`, `get` and `add`, and for
  `AttachmentUploadError.attachment`. Migration, field by field:
  - `oid` → `_oid`
  - `id` → `id` (unchanged: the number attachment.img addresses)
  - `name` → `Name`; `filename` → `Filename`; `description` →
    `Description`; `createDate` → `CreateDate`
  - `contentType` → `ContentType` (the recorded one)
  - `createdBy` → `["CreatedBy.Name"]` (the select path, as selected)
  - on `get`: `contentType` (the served type, falling back to the
    recorded one) → `servedContentType ?? ContentType`;
    `recordedContentType` → `ContentType`
  `add`'s options (`filename`, `contentType`, `name`, `description`,
  `inlineLimit`) are unchanged. The row type is closed (it does not
  extend `Asset`): it has these keys and the ones a `select` named, so a
  read the migration missed (`row.filename`) is a compile error rather
  than `undefined`.

### Added

- **`client.attachments.list` / `page` take a `select`**: more to read
  with each attachment, as a query's `select` on Attachment
  (`Category.Name`, `Asset.Number`, a sub-select). Each row then carries
  those keys too, as selected, translated like any row and typed by what
  was selected. Migration: a second query for an attachment's other
  attributes becomes `list(asset, { select })`.
- **A one-request read for a small attachment**:
  `client.attachments.get(id, { inline: true })` reads the metadata and
  the bytes in one query.v1 request (the Attachment's `Content` comes
  back as Base64 beside its row) where the default is two (the row, then
  attachment.img). For small files: the response is a third larger than
  the file and is held in memory whole. `servedContentType` is then
  null. Migration: none; add `{ inline: true }` where a thumbnail
  or a small text file is read.
- **`normalizeQuery(query)`**: a query written with rest-1's spellings
  becomes the `QueryBody` every read takes — `sel` → `select`, a textual
  `where` → `filter`, comma-joined `select` / `sort` / `findin` → lists,
  a `"size,start"` page → `{ size, start }`, sub-selects the same way. A
  `QueryBody` comes back equal. Saying one thing twice (`sel` and
  `select`) or asking for `deleted` is a `UsageError`. `QueryBody` itself
  gains no alias. Migration: a consumer's own `sel`-to-`select` shim
  becomes `client.query(normalizeQuery(q))`.
- **`@versionone/agility-sdk/testing`** exports `FakeAgilityClient`: a
  real `AgilityApiClient` over a transport that sends nothing. A test
  scripts answers in the model's shape (`onQuery("Story", rows)`,
  `onSend(outcome)`, `onRequest(path, answer)` for any other endpoint)
  and asserts on what was asked (`asked`, `sent`, `requests`). A scripted
  list is paged by the fake, a write answers OIDs without a script, and a
  read nothing was scripted for throws a `UsageError` instead of reading
  as empty. `resolve.numbers` finds a number among the scripted rows,
  a query from a create's alias reads the created asset back, `localize`
  echoes a tag `onLocalize` did not script, and `fake.transport` can
  serve a client the code under test builds itself. It evaluates no
  filter and applies no write. Migration: a
  hand-written fake client or fake Transport in a consumer's tests can be
  replaced by it; nothing requires that.
- **`apiErrorFromResponse(status, data)`**: the `ApiError` the fetch
  transport throws for a refused response, exported for a custom
  `Transport` to throw, so message, `kind` and `details` are the same
  whichever transport sent the request. Migration: a custom transport's
  `new ApiError(text, status)` becomes `apiErrorFromResponse(status,
  body)`.
- **`@versionone/agility-sdk/wire`**: the wire modules (`assetApi`,
  `queryV1`, `rest1`, `meta`, `loc2`, `attachment`, `fields`, `select`)
  under their own import path. The root still exports them in this
  alpha and stops in the next. Migration: `import { assetApi } from
  "@versionone/agility-sdk"` → `from "@versionone/agility-sdk/wire"`.

### Fixed

- **`Outcome.requestId` after `assets.sendGuarded` and `batch.run`** is
  the server's id when the batch went out in one request (the usual
  case); it was always null. It stays null when the batch took several
  sends. (a CLI consumer.) Migration: none.

### Documented

- `Page.more` is the pager's signal: with a total it is exact; when
  `total` is null it is whether the page came back full, so a pager
  offers "next" on `more`, never on `total`.
- `kind: "usage"` (on `ApiError.kind`): the SDK refused the call before
  sending anything — no request reached the server and `status` is 0.
- `ClientConfig.baseUrl` with a custom `Transport`: the transport alone
  decides where requests go; `baseUrl` is then used only for the links
  the client builds (`client.urls.*`, `embeddedImages.normalize`), so
  give it the instance's public URL.
- **For authors of a custom `Transport`** (this should have been under
  "Breaking" in alpha.5): a request with `acceptNotModified` must
  resolve to `undefined` on a 304, after calling `onResponse` with the
  304's status and headers, instead of rejecting. `client.meta.etag`,
  `meta.read`, `meta.readType` and `schema.revalidate` send such
  requests. And `retries` / `timeoutMs` configure the built-in fetch
  transport only: a client given its own Transport resends nothing unless
  that transport does.
- `client.meta` answers the model's `Metamodel` / `AssetType`
  (references as tokens), not meta.v1's own document; its doc said
  "raw".
- `client.query`'s doc said a resend needed `retries` raised from 0 and
  that `details` was the whole error document; both changed in alpha.5
  and the doc now says so.

## 1.0.0-alpha.6

- The generated model is refreshed from meta.v1 26.3.2.13 (was
  26.3.1.13): no type, attribute, flag or operation changed between the
  two; only the version stamp moved.

### Breaking

- **Node 22 or later** (`engines.node` is `>=22`, was `>=18`), and `dist`
  is now built for Node 22+ (tsup's `target` was `node18`). Node 18
  reached end of life in April 2025 and Node 20 in April 2026; neither
  gets security fixes. CI tests the maintained LTS lines, 22, 24 and 26,
  so a consumer on 18 or 20 was already untested. (The chat-bot consumer
  runs 24 and the CLI consumer requires 22; the browser app consumer
  does not run on Node.)

## 1.0.0-alpha.5

### Added

- **Conditional schema reads** (for a browser app consumer). meta.v1 sends one
  strong ETag for the whole schema (`"26.3.1.13.<stamp>"`, the same on
  the document, a type and an attribute) and honours `If-None-Match` with
  a 304. `client.meta.read({ ifNoneMatch })` and `readType(token, {
  ifNoneMatch })` answer `{ value, etag }`, or null without a download when
  the tag still matches; `client.meta.etag()` reads the tag alone from
  the smallest resource. `TypeCache.etag` remembers the tag the loaded
  types came with, and `client.schema.revalidate()` asks the server in
  one small read and drops the loaded types only when the tag moved —
  what a browser app's metamodel store does by hand. Transport: a request with
  `acceptNotModified` resolves to undefined on a 304 after `onResponse`
  sees it.

### Changed

- **Idempotent requests are resent once by default** (`retries` now
  defaults to 1, was 0): a GET, a query.v1 read or a guarded batch that
  says so, after a network failure or a 5xx, 150 ms later. A plain write
  is never resent, as before. Pass `retries: 0` for the old behaviour.
  (a CLI consumer: the doc promised a retry the default never made.) A 429 counts
  as transient like a 5xx — the instance throttles per token — and a
  Retry-After is honoured when sent, up to 30 s.
- **A rejected query's `details` are the exceptions alone**
  (`{ type, message }[]`, exported as `QueryRejection`), not query.v1's
  whole error document; `message` is unchanged. (a CLI consumer: a formatter that
  printed details printed a JSON document.)
- **`CommandFailureDetail.echoed` is not enumerable**: still readable on
  every failure for a corrected resend, but a serialised failure (a
  receipt, a log line, a bot's result) carries index, message and
  violation only. (chat-bot and CLI consumers: re-mapping failures to keep results
  small.)
- **The committed `metamodel.json` names no instance**: every `href` is
  spelled from `/meta.v1/` (`scripts/download-metamodel.mjs` rewrites
  them on a pull). The generated types are unchanged; nothing in the SDK
  reads an href.

## 1.0.0-alpha.4 — what the three adoptions asked for

### Added

- **Two narrow rest-1 paths** (for a browser app consumer): `client.data.operate(oid,
  op)` runs an operation for its result — api/asset performs a Copy but
  reports only the source; rest-1 answers the copy's OID — and
  `client.copy(oid)` is that for Copy. `client.data.template(type, {
  ctx })` reads `New/<Type>?ctx=`: what the type's initializer fills in
  for a context (a Timebox's next name and dates, schedule, state and
  owner; a Story's carry-over from a Request), translated like a row,
  without an `_oid`. Neither sends attribute values: rest-1 still carries
  no update path.
- **`client.fields`**: `describe(type, scope)` joins what a form needs —
  the attributes the server requires on a create (meta), the ones the
  product shows for the type in that scope (`api/visibleFields`, custom
  fields included once configured), and the scope's scheme's important
  fields with whether they are enforced at close; `visible(types,
  scopes)` and `visibleByAsset(oid)` are the endpoints alone. New wire
  module `fields`.
- **`client.urls.asset` throws a `UsageError` for anything that is
  neither an OID token nor an asset Number** (it built a URL from any
  string before). This was a breaking change and was not listed as one
  when alpha.4 shipped. Migration: validate, or catch the `UsageError`.
- **`client.urls.asset` takes an asset Number** as well as an OID
  (`assetdetail.v1?Number=S-01001`): the readable form a CLI prints and a
  chat message shows (a CLI consumer, a chat-bot consumer).
- **`Outcome.requestId`**: the server's id for a batch, worth logging
  (a chat-bot consumer). Null for an outcome merged from several sends.
- `outcomeOf` tolerating a partial envelope is now a stated contract
  with a test: consumers' fakes may send only the fields they need.

### Fixed

- `parseViolation`: `tag` is null for the token spelling
  (`Violation'Invalid'Epic.Scope`); it was the token, which is not a loc-2
  tag (a CLI consumer).
- `CHANGELOG.md` ships in the npm package.
- Doc notes: `kind: "usage"` means nothing was sent (status 0), so an
  error formatter should not blame the server; `client.query`'s resend
  after a failure needs `retries` above its default of 0; the deprecation
  notes on `queryV1` and `assets.query` say where each endpoint is.

### Migration note (from alpha.3's read path)

- A rejected query through `client.query` is an `ApiError` with kind
  `invalid` and code `QUERY_REJECTED`; `message` holds the server's
  sentences and `details` its whole error document. A formatter that
  printed `details` for api/asset's `CommandFailureError` now prints a JSON
  document; print `message`.

Alpha releases may break between versions. Every breaking change is listed
here with the one-line migration a consumer applies. A renamed export keeps
its old name as a `@deprecated` alias for one alpha and is removed in the
next; `1.0.0` follows the browser app consumer's adoption, and semver after that.

## 1.0.0-alpha.3 — the breaking batch

### Breaking

- **`client.assets.send` answers an `Outcome`, not the api/asset envelope.**
  `created`, `modified`, `operated` (momentless OIDs), `failures` (by index,
  each with its parsed `violation`), `queryResults` (one slot per query
  command, `null` where it failed), `durationSeconds`. Migration:
  `res.assetsCreated.oidTokens` → `res.created`;
  `res.commandFailures.count` → `res.failures.length`;
  `res.queryResult.results[i]` → `res.queryResults[i]`. The wire module
  `assetApi.send` still returns the envelope for a passthrough.
  `CommandFailureError` gains `outcome` beside `response`.
- **Every SDK error is an `ApiError` with a `kind`** (`auth`, `forbidden`,
  `notFound`, `invalid`, `transient`, `aborted`, `commandFailure`,
  `protocol`, `usage`, `unknown`). Mistakes caught before any request
  (an unpaged read, an empty batch, a bad OID token or asset number) throw
  `UsageError`, not `Error`/`TypeError`. `UnguardableError` is a
  `UsageError`; `GuardedPassError`, `BatchSendError`, `BatchRecordError`
  and `AttachmentUploadError` are `WrappedError`s carrying the cause's
  kind. Migration: a `catch` on `TypeError` becomes `instanceof
  UsageError`; a branch on `status === 401` can become `kind === "auth"`.
- **rest-1 reads take a query's spelling**: `client.data.list(type, {
  select, filter, … })`. `sel` and `where` still work this alpha
  (deprecated) and go in the next.

### Deprecated (removed in the next alpha)

- `client.queryV1.query` / `.queries` → `client.query` / `client.queries`.
- `client.assets.query` / `.queries` → `client.query` / `client.queries`
  (or `client.queryPage` for a total).
- `client.attachments.url`, `client.embeddedImages.url` →
  `client.urls.attachment`, `client.urls.embeddedImage`.
- rest-1 `sel` / `where` → `select` / `filter`.

### Added

- The generated model is refreshed from meta.v1 26.3.1.13 (it was a
  0.0.0.0 dev build): `Workflow`, `TeamWorkflow` and `WorkflowTransition`
  arrive, with `Status.AllowedStatusTransitions`,
  `Status.WorkflowStatusTransitions`, `Role.AllowedStatusTransitions` and
  `Team.TeamWorkflows`. Nothing was removed or changed.
  `scripts/download-metamodel.mjs` now strips an instance's own
  definitions and reports them, so a refresh is reviewable.
- Reads on the client: `client.query`, `queries` (query.v1: read-only,
  retried like a GET), `client.get(oid, select)`, `client.queryPage(q)`
  (total and `more`, via api/asset), `client.pages(q, { limit })` and
  `client.all(q, { limit })` (page by page up to a limit, default 1000),
  `client.me()` (the member the credentials belong to).
- Typed queries: a literal `from` completes `select` from the type's
  attributes, and rows are typed by what was selected (`row.Name` a
  string, `row.Nmae` a compile error, `Status.Name` unknown, an aggregate
  a number). An OID as `from` types by its type. `from` still takes an
  alias or an unknown type; variables and `query<Story>` work as before.
- Custom list types (`Custom_<Name>`, the one custom asset type Agility
  allows, a subtype of List) type as `CustomList`: List's attributes and
  the type's own token as `AssetType`, as a `from` or as an OID. Custom
  attributes (`Custom_…`) and the reciprocal side of a custom relation
  (`ReciprocalOf_…`, which the server adds on the related type) are
  accepted on every type as attribute values.
- `client.urls.asset(oid)`: the asset's page (`assetdetail.v1?oid=`).
- `parseViolation(message)` and `CommandFailureDetail.violation`: the
  rule, attribute token and loc-2 tag of a validation failure.
- `kindOf(status, code)`, `ErrorKind`, `UsageError`, `WrappedError`.

## 1.0.0-alpha.2

- Releases are staged with `npm stage publish` and approved by a
  maintainer with 2FA.

## 1.0.0-alpha.1

- Batch reverse uses the type's operations and the close cascade; the
  guard sends a second command on one asset as a second pass; Moment is
  never a guard stamp.

## 1.0.0-alpha.0

- First publish: `AgilityApiClient`, wire modules for api/asset,
  query.v1, rest-1 reads, meta.v1, loc-2.v1 and attachments; services for
  schema, resolve, guard, batch, attachments and embedded images.
