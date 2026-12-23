# Voice-over script

Length: **2:54**. 378 spoken words, about 145 words a minute with short pauses. If you speak more slowly, hold the last frame of the scene. You have up to 3:00.

Clip times come from `recordings/TIMESTAMPS.md`. All paths start from the `kit/` folder. Every number is in `facts/METRICS.md`.

## Table for the editor

| Time | Part | On screen | Spoken text | On-screen text |
|---|---|---|---|---|
| 0:00 to 0:10 | Hook | `recordings/en-desktop-journey.mp4` 0:42.2 to 0:48.1. Clip 6 s: hold the last frame | This is Sami. At school, he asks for help on his own nine times out of ten. At home, only three. | School 9 of 10 · Home 3 of 10 |
| 0:10 to 0:18 | Problem | `screenshots/en-phone/02-teacher-home.png` and `screenshots/en-phone/09-family-question.png` | His teacher sees the school. His mother sees the home. Nobody sees the whole picture. | Two places, two halves of the picture |
| 0:18 to 0:29 | The agent | `recordings/en-desktop-journey.mp4` 0:00.3 to 0:03.3. Clip 3 s: hold the last frame | Washijah is an AI agent for this gap. Its goal is simple. A skill used in one place should also appear in the other. | Washijah · Skill Generalization Agent |
| 0:29 to 0:37 | Trigger | `recordings/en-desktop-journey.mp4` 0:18.5 to 0:26.4. Clip 8 s: fits as it is | The teacher records what she saw today. There is no chat, and no prompt to write. | A new observation starts the agent |
| 0:37 to 0:52 | Thinking | `recordings/en-agent-timeline.mp4` 0:00.3 to 0:18.5. Clip 18 s: trim, keep the moments named in the text | She saves, and the agent starts by itself. It recalls past trials. It reads this week's numbers. It finds a sixty-point gap. Then Gemini writes one question, and fixed rules check it. | Live steps, real Gemini |
| 0:52 to 1:02 | Family question | `recordings/en-desktop-journey.mp4` 0:48.1 to 0:57.3. Clip 9 s: hold the last frame | Sami's mother gets the question. What is the place like during play time? She taps one answer. The TV is on. | One question, one tap |
| 1:02 to 1:18 | Suggestion | `recordings/en-desktop-journey.mp4` 0:57.3 to 1:13.5. Clip 16 s: fits as it is | Her answer starts a new run. The agent searches its knowledge base. It suggests one change: lower the TV sound for one week. If she had said the place is quiet, this option would be gone. | Her answer changes the plan |
| 1:18 to 1:32 | Approval | `recordings/en-desktop-journey.mp4` 1:13.5 to 1:46.0. Clip 32 s: trim, keep the moments named in the text | Nothing has started yet. The teacher reads the plan and approves it. Then the mother agrees. Only then can the teacher start the trial. The database blocks it without both approvals. | Teacher approves · Family approves · Trial starts |
| 1:32 to 1:47 | Scheduled check | `recordings/en-scheduled-check.mp4` 0:00.0 to 0:14.9. Clip 15 s: fits as it is | The trial takes one week. The agent is set to check once a day, with no page open. Here, we moved time forward and pressed the button. It compares before and after. | Demo: time moved forward |
| 1:47 to 2:00 | Result | `recordings/en-scheduled-check.mp4` 0:14.9 to 0:22.8. Clip 8 s: hold the last frame | In this story, home goes from thirty to seventy percent. These numbers are simulated. The agent suggests keeping the change. It also says that other things may have helped. | Simulated data |
| 2:00 to 2:20 | Safety and approval | `diagrams/guardrails.png` | We work with children, so safety comes first. Families see only their own child. The child's registered name is removed from notes before the AI reads them. If a note shows serious concern, the agent stops and tells the teacher. It never gives a diagnosis. | People decide. The agent never starts a trial. |
| 2:20 to 2:39 | What we tested | `facts/METRICS.md` (make a card with the numbers) | We wrote twenty-five test scenarios and ran them with real Gemini. All of them passed. The full journey also worked five times in a row on the live site. The data was fictional. We have not tested in a real school yet. | 25 of 25 scenarios · 5 of 5 live journeys · Fictional data |
| 2:39 to 2:54 | Next step and team | `recordings/en-desktop-journey.mp4` 2:11.9 to 2:21.4. Clip 10 s: hold the last frame | Next, we want a special education teacher to review our rules. Then, a small pilot with one school. We are Mohammed, Ali and Abdullah, the Internationals team. The demo is open. Please try it. | washijah.vercel.app/demo |

## Notes

- Keep the "Simulated data" label visible in the result scene, or add it on screen.
- Do not cut out the sentence about the simulated numbers, or the one about not testing in a real school.
- On 23 December 2026 the daily check had not yet run by itself for the first time. The script says "is set to check". Once you have seen it run, you may say "checks once a day".
- Say "Washijah" as wa-SHEE-jah. Please check this with the team.

## Text to read aloud

Read one paragraph, stop for a breath, then read the next. Each paragraph is one scene.

This is Sami. At school, he asks for help on his own nine times out of ten. At home, only three.

His teacher sees the school. His mother sees the home. Nobody sees the whole picture.

Washijah is an AI agent for this gap. Its goal is simple. A skill used in one place should also appear in the other.

The teacher records what she saw today. There is no chat, and no prompt to write.

She saves, and the agent starts by itself. It recalls past trials. It reads this week's numbers. It finds a sixty-point gap. Then Gemini writes one question, and fixed rules check it.

Sami's mother gets the question. What is the place like during play time? She taps one answer. The TV is on.

Her answer starts a new run. The agent searches its knowledge base. It suggests one change: lower the TV sound for one week. If she had said the place is quiet, this option would be gone.

Nothing has started yet. The teacher reads the plan and approves it. Then the mother agrees. Only then can the teacher start the trial. The database blocks it without both approvals.

The trial takes one week. The agent is set to check once a day, with no page open. Here, we moved time forward and pressed the button. It compares before and after.

In this story, home goes from thirty to seventy percent. These numbers are simulated. The agent suggests keeping the change. It also says that other things may have helped.

We work with children, so safety comes first. Families see only their own child. The child's registered name is removed from notes before the AI reads them. If a note shows serious concern, the agent stops and tells the teacher. It never gives a diagnosis.

We wrote twenty-five test scenarios and ran them with real Gemini. All of them passed. The full journey also worked five times in a row on the live site. The data was fictional. We have not tested in a real school yet.

Next, we want a special education teacher to review our rules. Then, a small pilot with one school. We are Mohammed, Ali and Abdullah, the Internationals team. The demo is open. Please try it.
