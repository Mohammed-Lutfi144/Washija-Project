# Washijah: Skill Generalization Agent

Summary report · Create AI Agents Championship · Best Societal AI Agent
Try it: https://washijah.vercel.app/demo

## The problem

A child with a developmental disability may learn to ask for help at school and still not do it at home. The teacher and the family each see half of the picture. The difference between the two places can go unnoticed, and advice sent home may not fit what is happening there.

## Who it serves

- **Children** in special education who are learning everyday skills.
- **Teachers**, who set the skill and the goal, and approve every plan.
- **Families**, who answer one short question and agree to a small trial.

## The agent

**Goal.** A skill the child uses in one place should also appear in the other. The agent follows one skill per student at a time.

**Triggers.** It is not a chat. It starts when someone saves an observation, answers its question or rejects its suggestion, or when the teacher asks for a run. A check once a day finds families who have not replied for three days, trials that are due for review, and trials that ended without enough data.

![The agent loop](kit/diagrams/agent-loop.png)

**Tools.** It has nine: read the week's totals, recall memory, calculate the gap, scan notes, search the knowledge base, ask the model, check the output, compare a trial, and record the decision. The teacher sees each step, its result and its time.

**Loop.** Code calculates the gap and decides which options are allowed. Gemini writes one question or one plan, in English and Arabic. Fixed rules then check the text. If the model is slow or unavailable, fixed rules finish the step.

**The family's answer changes the plan.** If they say the TV is on, the agent may suggest lowering the sound. If they say the place is quiet, that option is removed.

**Memory.** It remembers answers, rejected suggestions and finished trials. It does not repeat a change that failed or was rejected that week. After two rejections in a week, it stops and leaves the decision to the teacher.

**Human approval.** The teacher approves first, then the family. The database blocks a trial without both approvals. Any edit cancels earlier approvals, and either side can stop a trial.

## Privacy and safety

- Families see only their own child, and teachers see only their own students. The database enforces this.
- The model receives totals, the chosen answer and short notes. The child's registered name is removed from notes first.
- Notes are treated as data. Text that looks like an instruction to the AI is withheld from the model.
- Signs of serious concern stop the run and go to the teacher, without calling the model.
- Diagnosis, medicine, links and advice to delay help are rejected.

![Guardrails](kit/diagrams/guardrails.png)

## What we tested

All results use fictional data. Measured on 23 December 2026.

| Check | Result |
|---|---|
| Evaluation scenarios with real Gemini | 25 of 25 passed. 11 needed the model, and its own answer was used in all 11 |
| Full journeys in a row on the live site, phone size | 5 of 5 passed, in Arabic and English |
| Database access checks | 292 of 292 passed |
| Family question, agent run time | 76.3 s before the redesign, 1.0 and 1.8 s after (2 runs) |
| Suggested plan, agent run time | 35.3 s before, 0.9 to 2.9 s after (9 runs) |
| Longest wait when no model answers | About 10 s, then fixed rules finish |

The scenarios and run times come from a local environment. We wrote the 25 scenarios ourselves. Four of them simulate a model fault on purpose, and ten are decided by rules alone.

## How it is built

One Next.js app on Vercel serves the web and the Android app. Supabase holds the data and controls access. Gemini has a primary and a fallback model, and fixed rules come last.

![Architecture](kit/diagrams/architecture.png)

## Known limits

- It has not been used with real children, families or teachers, so we have no evidence yet that it helps.
- Our thresholds need review by a special education teacher: 5 opportunities over 3 days in each place, and a 10-point gap.
- A before-and-after comparison does not prove that the change caused the improvement.
- The agent can suggest three kinds of change. Some of the model's wording is generic, and the teacher can edit it.
- Note scanning uses word patterns and can miss unusual wording.
- Only the agent's pages are in English. The rest of the platform is in Arabic.

## Roadmap

1. **Educator review** of the skills, thresholds and wording.
2. **Pilot** with one school, to measure use, replies and usefulness.
3. **Voice input**, for teachers and families who prefer speaking to typing.
4. **More dialects**, beyond the Modern Standard Arabic the agent writes today.

## Team

**Internationals**

- **Mohammed Basif**, team lead and developer
- **Ali Hassaan**, idea owner and developer
- **Abdullah Bin Kuhail**, tester
