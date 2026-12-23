# Demo video script (2 min 40 s)

Record in English. Keep the "Fictional demo data" and "Simulated" labels visible. If the model is simulated, say so, as in the line at 0:50.

| Time | On screen | Voice |
|---|---|---|
| 0:00–0:15 | Demo entry page | "Sami asks for help on his own at school. At home, he doesn't. His teacher and his mother each see only half of this. Sami is fictional, but the situation is common." |
| 0:15–0:25 | Tap **Enter as teacher**, open Sami | "This is Washijah. Its agent helps a skill move from one place to the other." |
| 0:25–0:40 | Fill 2, 2, 0. Save | "The teacher records today's play. She doesn't ask the agent anything. Saving is enough to start it." |
| 0:40–1:00 | Agent steps appear | "The agent reads the week, recalls past trials and calculates the gap: 90 percent at school, 30 percent at home. It doesn't guess why. It decides to ask the family one question. For this recording, the language model is simulated." |
| 1:00–1:15 | Family phone: tap **TV or devices are on** | "On her phone, Sami's mother answers with one tap." |
| 1:15–1:40 | Teacher page updates by itself | "Her answer changes the plan. The agent searches its knowledge base, consults the model and checks the result against safety rules. It suggests one change: lower the TV sound during play. If she had said the room was quiet, this option would not be allowed." |
| 1:40–1:55 | Approval inbox. Approve, then the family agrees | "Nothing starts until the teacher approves and the family agrees. Either one can edit, refuse or stop." |
| 1:55–2:05 | Start the trial. Tap **Next week: home improves** | "For the demo, we move one week ahead with simulated data." |
| 2:05–2:25 | Trial result | "The agent wakes up for the review and compares each place separately. Home rose from 30 to 70 percent, and school stayed at 90. It suggests keeping the change, and it says other factors may have helped." |
| 2:25–2:40 | Today page with the list of runs | "Every step is visible to the teacher. If the model is slow or unavailable, fixed rules finish the job. Washijah: one skill, both places." |

## Before a live demo

1. Reset the data: `npm run demo:reset`
2. Open `/demo` in two separate browsers, one for each role, and switch both to English.
3. Do one full practice run, then reset again.

To show recovery live, start the server without `SKILL_AGENT_MODEL` and without a Gemini key. The run finishes with the label "Rule-based fallback".
