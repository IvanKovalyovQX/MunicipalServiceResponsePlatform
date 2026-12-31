# Specification: stage2-help-statistics (slice 11h-2)

Tier: fast. One help article, one link in the staff portal, new pictures. It ends the exceptions to DOC-05 of slices 11b, 11c, 11e-1, 11f and 11g.

## 1. Scope

**In scope:** the article `statistics` in `docs/help/uk` and `docs/help/en`; its place in the help lists of the portal and the admin panel; the help link on the page "Statistics"; a link to it from the article "Overdue thresholds"; new and renewed pictures of `pnpm test:look`.

**Out of scope:** any change of the figures, files, texts or look of the statistics page apart from the link; help for residents; an article for executors, who have no statistics; speed, recovery and the release page (11h-3 to 11h-5).

## 2. Behaviour

- **Readers:** controller, portal admin, platform admin. An executor does not find it in the list, the search or by address.
- **Order:** after the articles about complaints and before "Approving requests and managing staff".
- **Link on the page:** the standard line of the portal, "Help: Statistics" by the present text `help.link`, which opens the article in a new tab. It is there in every state of the page for the three roles, also without a city or with an error.
- **Related articles:** "Overdue thresholds" names "Statistics". The other way is not possible: a related article must be open to every reader, and thresholds are for the platform admin only.
- Names of fields and buttons in bold are the texts of the interface, checked by a test.

## 3. Text of the article

[article-en.md](article-en.md) and [article-uk.md](article-uk.md) are the texts to approve. The build copies them to `docs/help`; afterwards the files there count.

## 4. Pictures

`pnpm test:look --update` once, then `pnpm test:look` without it (allowed by the human for this slice). Four pictures each (`uk`, `en`; 360 and 1280 px).

| Story | Why |
|---|---|
| `portal-statistics-units-above-the-threshold-states--none-above` | New: the page without units above their threshold |
| `portal-statistics-units-above-the-threshold--shown` | New: the page with them |
| `admin-overdue-thresholds--shown` | New: the page of thresholds from 11d |
| Pages with the menu of the portal, city pages of the admin panel, lists of help articles | Renewed: they changed on purpose in 11b, 11d and here |

Every changed picture is looked at. One that differs for another reason is a finding, not an update.

## 5. Open points

| ID | Choice made | Reason |
|---|---|---|
| O-1 | One article for three roles, not one for each | They see the same page; the only difference is the choice of a city |
| O-2 | The article says that a CSV file may show in one column in Excel, and advises XLSX | A known limit that a reader meets first |
| O-3 | It does not explain the times and limits of the services, such as the delay of a changed threshold | The page itself warns about late or missing data |

## 6. As built

- As specified; the only product code is the link of the page and the place of the article in the order.
- 34 pictures changed: 24 of the six admin stories with city tabs (one more tab, on a phone one more row of 44 px) and 10 of the portal at 1280 px (one more menu entry). The lists of help articles in the pictures belong to an executor and did not change. 12 pictures are new.
- The page without units above their threshold is the story `NoneAbove`; `January`, named here at first, has two such units.
- One apostrophe of the Ukrainian text was made typographic after the approval.
- **Known slip in the approved text:** the article says "whatever you have chosen below it" ("що ви обрали нижче"), but the fields are above the list. Left as approved; the owner is asked about it.
