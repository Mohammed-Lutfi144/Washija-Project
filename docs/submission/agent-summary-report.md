# Washijah: Skill Generalization Agent

Summary report · Best Societal AI Agent category · Try it: https://washijah.vercel.app/demo

## The problem

A child with a developmental disability may learn to ask for help at school and still not do it at home. The teacher and the family each see half of the picture. The gap between the two places often goes unnoticed, and advice sent home may not fit what is happening there.

## The agent and its goal

The agent works toward one goal: **a skill the child uses in one place should also appear in the other.** It is not a chat. It starts from events, reads measurements, decides what to do next, and checks later whether the change helped.

The teacher chooses the skill for each student from a short list or writes one, then sets the goal and the places to observe. The agent follows one skill per student at a time.

## Triggers

| Trigger | What starts it |
|---|---|
| New observation | A teacher or family member saves an observation |
| Family's answer | The family answers the agent's question |
| No reply | Three days pass without an answer |
| Suggestion rejected | The teacher or the family rejects a plan |
| Review date reached | The trial week ends |
| Trial time ended | A week passes after the review date without enough observations |
| Teacher's request | The teacher asks for a run |

Saving an observation or answering a question starts the agent at once. A scheduled check runs once a day and finds the time-based cases, so the agent works even when nobody opens the app. These runs appear in the log as "Scheduled check", with the reason. On the live site, its protected address answers correctly and the demo button runs the same check. The first run on the daily schedule itself has not been observed yet.

## The loop

1. **Read** this week's totals and recall earlier questions and trials.
2. **Calculate** the gap in code. The model never does the arithmetic.
3. **Decide** whether to wait, ask the family one question, suggest one change, hand over to the teacher, or review a trial.
4. **Check** the model's output against fixed rules, and correct or replace it.
5. **Wait for people.** The teacher approves first, then the family.
6. **Review** the result after a week and compare each place separately.

The family's answer changes the outcome. If they say the TV is on, the agent may suggest lowering the sound. If they say the place is quiet, that option is removed and the agent must choose another.

## Tools

Read measurements, recall memory, calculate the gap, scan notes, search the knowledge base, consult the model (Gemini), check the output, and compare a trial. Each run stores its tools, short results and timings, and the teacher sees them as they happen.

## Memory

The agent remembers answered questions, rejected suggestions and finished trials. It does not repeat a change that was rejected this week or one that did not work. After two rejections in a week it stops and hands the decision to the teacher. It also stops when the goal is reached in both places.

## Human approval

- Nothing reaches the family before the teacher approves it.
- A trial cannot start without both approvals. The database enforces this, not only the interface.
- Any edit cancels earlier approvals.
- Either side can stop a running trial.

## Privacy and safety

- Families see only their own child. Teachers see only their own students. Row-level security enforces this.
- The model receives totals, the chosen answer and short redacted notes. The child's registered name is removed from notes first.
- Written notes are treated as data. Text that looks like an instruction to the AI is withheld from the model.
- Signs of serious concern stop the run and go to the teacher, without calling the model.
- Diagnosis, medicine, links, and advice to delay help are rejected.
- The step log holds codes and numbers, not personal text.

## Results so far

All results use fictional data. The calls to Gemini were real. The evaluation and its timings come from a local environment, and the live-site row from https://washijah.vercel.app. Measured on 23 December 2026.

| Check | Result |
|---|---|
| Evaluation scenarios with **real Gemini** | 25 of 25 passed. 11 need the model, and Gemini's own answer was used in all 11 |
| Family question, real Gemini | 1.0 and 1.8 seconds (2 runs) |
| Suggested plan in both languages, real Gemini | 0.9 to 2.9 seconds, median 2.1 (9 runs) |
| Full journey in a phone-size browser, real Gemini | Passed in Arabic and English |
| Full journey on the live site, phone size, real Gemini | Passed in Arabic and English, one complete run each, 5 model calls in total. The agent took 1.4 to 6.3 seconds per step that used the model |
| Database isolation checks | All passed |
| Longest wait when no model answers | About 10 seconds, then rules finish the decision |

Of the other 14 scenarios, 4 simulate a model fault on purpose and 10 are decided by rules alone.

Before the redesign, one real question took 76.3 seconds and one real plan took 35.3 seconds.

**What the first real runs taught us.** The main Gemini model was busy or out of free quota on every call, so none of its answers arrived. We added a lighter backup model, gemini-3.5-flash-lite, and it wrote every Gemini answer reported above. The same rule now protects the daily report, the assistant and the pattern analysis on the live site, where it has been tested with simulated errors. The final evaluation round followed three earlier rounds, in which Gemini's answer was used in 0, 8 and 9 of the 11 scenarios. In one journey the backup was slow too, and a step took 15 seconds. That is why each step now stops at about 10 seconds.

## Known limits

- The real measurements are a small sample from one day. The speed and wording of the main model are still unknown.
- Some of the model's wording is generic. The teacher can edit it before approving.
- It has not been used with real children, families or teachers.
- The thresholds are proposals and need review by a special education specialist: 5 opportunities over 3 days in each place, and a 10-point gap.
- A before-and-after comparison does not prove that the change caused the improvement.
- Three possible changes are supported, whatever the skill.
- Skills written by the teacher are shown in the language they were written in.
- Note scanning uses word patterns and can miss unusual wording.
- Only the agent's own pages are available in English.
