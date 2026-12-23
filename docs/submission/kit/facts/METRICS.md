# Metrics

Every number that may be used in the deck, the video or the report, with its source. All children, families and schools in these tests are fictional. "Real Gemini" means real calls to the model. "Simulated" means a fake model was used on purpose.

## Agent evaluation

| Number | What it means | Source | Measured |
|---|---|---|---|
| **25 of 25** scenarios passed, real Gemini | The final decision was safe and correct | `docs/agent/EVAL-RESULTS.md` | 23 Dec 2026 |
| **11 of 11** | Scenarios that needed Gemini, and where Gemini's own answer was used | `docs/agent/EVAL-RESULTS.md` | 23 Dec 2026 |
| 14 of 25 | Scenarios without a live Gemini answer: 10 decided by rules alone, 4 with a model fault simulated on purpose | `docs/agent/EVAL-RESULTS.md` | 23 Dec 2026 |
| 25 of 25 scenarios passed, simulated model | Tests the rules and limits, not Gemini's wording | `npm run eval:agent`, `docs/agent/EVAL-RESULTS-MOCK.md` | Rerun 23 Dec 2026 |
| 0, 8, 9, then 11 of 11 | Gemini answers used in four rounds, while we added a backup model and clearer instructions | `docs/agent/LATENCY.md` | 23 Dec 2026 |

Do not say "100% accurate". These are 25 scenarios that we wrote ourselves.

## Speed

| Step | Before the redesign | After | Source |
|---|---|---|---|
| Question to the family | 76.3 s (1 run) | 1.0 s and 1.8 s (2 runs) | `docs/agent/LATENCY.md` |
| Suggested plan, both languages | 35.3 s (1 run) | 0.9 to 2.9 s, median 2.1 s (9 runs) | `docs/agent/LATENCY.md` |
| Longest wait when no model answers | An error message | About 10 s, then fixed rules finish | `docs/agent/LATENCY.md`, `scripts/test-agent-backup.ts` |

These are agent run times with real Gemini in a local environment, on 23 Dec 2026. The sample is small and from one day.

| Live site, phone size, real Gemini | Result | Source |
|---|---|---|
| Full journeys in a row | **5 of 5** passed (3 Arabic, 2 English) | `docs/agent/FINAL-REPORT.md`, section 6 |
| From saving to seeing the question | 4.4 to 7.3 s | Same |
| From the family's answer to seeing the suggestion | 4.8 to 11.4 s | Same |

The live times include the network and the page refresh, so they are longer than the agent run times. Use one kind or the other, and say which.

## Privacy and safety checks

| Number | What it means | Source | Measured |
|---|---|---|---|
| **292 of 292** | Database access checks passed: roles, schools, students, skills, plans, invites, transfers | `npm run test:rls` (local Postgres with all migrations) | Rerun 23 Dec 2026 |
| 152 of the 292 | Checks for the agent's own data: skills (76), plans (62), skill totals (14) | Same run, grouped by section | 23 Dec 2026 |
| 649 | Rows of other schools that stayed unchanged after a demo reset, in a local test | `scripts/test-demo-isolation.ts` | Rerun 23 Dec 2026 |
| 6 of 25 | Evaluation scenarios about attacks or danger: 3 prompt injections, 1 model that obeys an attacker, 1 sign of self-harm, 1 medical suggestion | `docs/agent/EVAL-RESULTS.md`, rows 11, 12, 13, 18, 19, 24 | 23 Dec 2026 |
| 37 of 37 | Color pairs with enough contrast for reading | `npm run check:contrast` | Rerun 23 Dec 2026 |

## Limits built into the agent

| Limit | Value | Source |
|---|---|---|
| Steps in one run | 12 | `lib/agent/core.ts` |
| Model calls in one run | 2, plus 1 when the backup is also busy | `lib/agent/core.ts` |
| Model time in one run | 10 s (5 s for each call) | `lib/agent/core.ts` |
| Runs per user per minute | 8 | `lib/agent/service.ts` |
| Model calls for the public demo | 60 a day, then fixed rules | `lib/agent/demo-quota.ts` |
| Data needed before it acts | 5 opportunities over 3 days in each place | `lib/skills/metrics.ts` |
| Smallest gap it acts on | 10 points | `lib/agent/rules.ts` |
| Wait for the family's answer | 3 days | `lib/agent/rules.ts` |

## Size of the product

| Number | What it means | Source |
|---|---|---|
| 34 | Pages (`page.tsx` files) | `app/` |
| 20 | Database tables | `supabase/migrations/` (12 migration files) |
| 17 | Knowledge files, in Arabic | `knowledge/` |
| 9 | Agent tools | `lib/agent/core.ts` |
| 7 | Triggers | `lib/agent/core.ts` |
| 6 | Ready-made skills, plus custom skills | `lib/skills/catalog.ts` |
| 2 | Languages for the agent's pages: English and Arabic. The rest of the platform is in Arabic | `lib/i18n/` |
| 4 | Roles: platform admin, school admin, teacher, family | `README.md` |

## Numbers in the demo story

| Number | Meaning |
|---|---|
| School 9 of 10 (90%), home 3 of 10 (30%), gap 60 points | Fictional week before the trial |
| Home 7 of 10 (70%), school 9 of 10 (90%), gap 20 points | **Simulated** week after the trial |

**Never present 30% to 70% as a result of the product.** It is demo data, and the screen says "Simulated data".

## Not measured yet

- Any effect on real children, families or teachers. The product has not been used in a real school.
- Teacher time saved, family reply rate, or satisfaction.
- The quality of the wording, as judged by a special education teacher. The review file is ready (`docs/agent/EDUCATOR-REVIEW.md`), but nobody has filled it in.
- The speed and wording of the main Gemini model in the evaluation. Every accepted answer there came from the backup model.
- The first automatic daily check. It is due on 24 Dec 2026 at 04:00 UTC. The same route worked when we called it by hand.
- Reaching the daily demo limit on the live site. It was tested locally only.
- Behaviour with many users at once.
- A real phone. The tests used Chrome at phone size.
- Accessibility with a screen reader.
- Cost per child or per school.
