# Acceptance criteria: stage1-speed (slice 9c)

"The command" is `pnpm test:speed`. "The reads" are the 36 public `GET` operations of `spec.md` 5.4. "Full run" is the command without `--only`. "The last line" is the last line that the command itself prints; pnpm may add its own notice after an exit code other than 0. Judging cases that a healthy system does not produce are shown by automated tests that run the command's own measuring and judging against stand-ins.

## AC-01 (P1) One command, one verdict <- D-01, D-02, D-03, NFR-04, NFR-05

- **Given** a computer with Docker, the images of the development system and the images `msrp-tippecanoe` and `msrp-media-tools` already there, an installed Chromium and the map files in `.cache/osm/kyiv`
- **When** the person who prepares a release runs the command
- **Then** it prepares its own system and data without further input and prints one summary with every read, the mix, the peak of database connections and all ten districts
- **And** the last line is `SPEED: PASSED` with exit code 0 when every limit is kept, or `SPEED: FAILED` with exit code 1 and one line for each reason, naming the read or district, its figure and its limit
- **And** after a missed limit the remaining figures are still taken.

## AC-02 (P1) Working data cannot be reached <- D-13, D-09

- **Given** the development system `msrp-*` with data, running without applications and tests, or stopped; and `GATEWAY_URL=http://localhost:3000` and `TOTAL=10` set in the caller's shell
- **When** the full run is made
- **Then** it gives the same kind of result with 100,000 complaints as without these, the number of rows in each table of the development databases (not `*_api` and `*_test`) and the list of objects in the development storage are the same before and after, a stopped system stays stopped, and nothing is downloaded from the map server
- **And** the run and its build read no `.env`, whether there is one or not (shown by automated tests)
- **And** `media-reads.mjs`, `complaint-moderation-reads.mjs`, `map-open.mjs` and the check of `complaint-data.mjs` used by them, when given an address on the shared PostgreSQL (port 5432, database `media` or `complaint_api`) or gateway (`localhost:3000`), or no address, stop with an error that names the setting, before any request or write
- **And** with `districts.json` or one `buildings-<id>.json` missing, the command stops before it starts anything, names the file and ends with exit code 1.

## AC-03 (P1) Reads cannot pass without proof <- D-01, D-03

- **Given** one of the following: an answer 500 (or 401, 404, a refused connection, no answer in 10 s) returned within 5 ms; an answer 200 with an empty list where the read expects data; a complaint card answered 200 with `filesUnavailable`; only the 150th of 200 answers being wrong; 99,999 complaints in either set of complaints; a read or variant without a result; a measuring program that ends with code 0 and no figures
- **When** the command judges that run
- **Then** the verdict is `SPEED: FAILED` with exit code 1 and names the read or the stage, and the reason.

## AC-04 (P2) A new read cannot be forgotten <- D-01

- **Given** the API contract with a new public `GET` operation that the list of reads does not have (for example `/cities/{cityId}/holidays`), or without one that the list has
- **When** the command or the unit tests of the measuring package run
- **Then** they fail and name the operation, and the command has started no container
- **And** `GET /auth/google` and `GET /auth/google/callback` are the only public `GET` operations not measured.

## AC-05 (P2) The map cannot pass without proof <- D-02, D-07, NFR-05

- **Given** one of the following: 0 or 9 districts; a district with fewer than five loads; a map that is never drawn; a drawn map that does not move on the tap; a resident application that does not build; a connection that is not slowed, for the page or for the map tiles that the map's worker loads; a `dist` folder left in `apps/citizen-web` from an older build
- **When** the command or `map-open.mjs` runs
- **Then** in the first six cases the verdict is failed, with exit code 1, and names the district or the reason
- **And** in the last case the measured application is built from the present source and `apps/citizen-web/dist` is the same as before.

## AC-06 (P2) Only its own things are removed <- D-13

- **Given** the shared `msrp-*` containers, another disposable system `msrp-bktest-other-*` (stopped) and their volumes are there
- **When** the run ends with `PASSED`, ends with `FAILED` (also in the preparation), or is stopped with Ctrl+C during the preparation or during a measurement
- **Then** no container, volume, process or temporary folder of this run is left (the generated tile folders of the run's cities in `.cache/osm` excepted)
- **And** every container and volume that was there before is still there
- **And** an interrupted run ends with `SPEED: INTERRUPTED` and exit code 130
- **And** while another disposable system is running, the command stops before it starts anything, names it, leaves it alone and ends with exit code 1.

## AC-07 (P2) One part alone is not a release result <- D-04

- **Given** a developer who works on one part
- **When** the developer runs `pnpm test:speed --only map` (or `reads`, or `mix`)
- **Then** only that part is measured, with the preparation it needs
- **And** with its limits kept the last line is `SPEED: PARTIAL (map), not a release result` with exit code 2; with a missed limit it is `SPEED: FAILED` with exit code 1
- **And** it never prints `SPEED: PASSED`; an unknown part (`--only maps`) ends with exit code 1 before anything is started.

## AC-08 (P2) Record and release rule <- D-04, D-06, D-12, NFR-05

- **Given** one full run, after which no measured and no measuring file was changed
- **When** the reader opens `docs/app-core/SPEED.md`
- **Then** it gives date, commit and whether there were uncommitted changes, computer, power source, load, amounts of data, every read and district figure, the slowest load of each district, the peak of database connections beside 100 allowed and 105 possible, the time of each stage and the verdict
- **And** it says that the result counts for this computer only, is no proof for the real servers, and names what the mix does not exercise
- **And** neither the page nor the summary of the command contains a password, token, cookie or email address
- **And** `TESTING.md` section 7 says that the person who prepares a release runs `pnpm test:speed` by hand before each release, for NFR-04 and NFR-05, and records it in `SPEED.md`.

## AC-09 (P2) NFR-06 and PRT-04 are traced <- D-05, D-10, NFR-06, PRT-04

- **Given** a resident who has submitted a complaint and an executor of its unit
- **When** the API test runs: the executor takes it, returns it, takes it again and transfers it to another unit, and after each step the resident reads the own complaint
- **Then** the resident reads `IN_PROGRESS`, `OPEN`, `IN_PROGRESS` and `OPEN`, without any other action of the resident, and the title of the test contains `PRT-04`
- **And** `docs/specs/stage1-speed/traceability.md` names file and test for NFR-06 (email part, with analytics noted as stage 2 and API-16 as a gap for 9f) and for PRT-04 (take, return, transfer, close, reject).

## AC-NFR-01 (P1) Every read on its own <- D-01, D-11, NFR-04

- **Given** 100,000 complaints, for the waiting list a separate set of 100,000 that all wait, one set after the other, and the map of Kyiv
- **When** each variant of each of the 36 reads is requested 200 times, 10 at a time, by the role of `spec.md` 5.4; the waiting list (page 1 and page 10) with all 100,000 complaints waiting
- **Then** for every variant at least 95% of the requests take under 500 ms and there is no error
- **And** a variant whose 95th percentile is 500 ms or more (the 190th fastest of 200) makes the verdict failed; one at 499 ms does not.

## AC-NFR-02 (P1) The same limit in a mix <- D-01, D-06, NFR-04

- **Given** 100,000 complaints
- **When** 30 requests are always under way, spread over all 36 reads as in `spec.md` 5.5, until every read has at least 200 finished requests, an error counting as one
- **Then** for each of the 36 reads, taken on its own, at least 95% of its answers take under 500 ms and there is no error
- **And** one slow read makes the verdict failed even when 95% of all requests together are under 500 ms
- **And** a refused database connection makes the verdict failed, and the highest number of connections seen is in the summary.

## AC-NFR-03 (P1) District maps <- D-02, D-07, D-08, NFR-05

- **Given** a production build of the present source, a 360 x 740 window, 9 Mbit/s down, 1.5 Mbit/s up, 170 ms round trip
- **When** each of the ten Kyiv districts is opened by its address five times, each time with an empty cache, and tapped in the middle as soon as shapes are drawn
- **Then** in every district the middle one of the five times until the map moves is 3,000 ms or less, and the slowest of the five is shown
- **And** a district with a middle time of 3,001 ms makes the verdict failed
- **And** one load of each district at 1.6 Mbit/s down (1.5 up, 170 ms) is shown in the summary, and its time, even "over 30 s", does not change the verdict.
