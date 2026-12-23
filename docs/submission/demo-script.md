# Demo video script (2 min 45 s, with voice)

Record in English on a phone-size screen. Keep the "Fictional demo data" and "Simulated data" labels visible.

**Before recording, check the label under "Agent steps".** If it says "Gemini", read line A at 0:35. If it says "Rule-based fallback", read line B or record again. Never mix them.

| Time | Beat | On screen | Voice |
|---|---|---|---|
| 0:00–0:15 | Problem | Demo entry page | "Sami asks for help on his own at school. At home, he doesn't. His teacher and his mother each see only half of this. Sami is fictional, but the situation is common." |
| 0:15–0:25 | Skill | Enter as teacher, open Sami. Point at the skill, the goal and the places | "This is Washijah. The teacher picked one skill, a goal, and where to observe it." |
| 0:25–0:35 | **Trigger** | Fill 2, 2, 0. Save | "She records today's play. She doesn't ask the agent anything. Saving is enough to start it." |
| 0:35–0:55 | **The agent thinks, step by step** | Steps appear one by one | "It recalls past trials, reads the week and calculates the gap: 90 percent at school, 30 percent at home. It doesn't guess why. It decides to ask the family." **A:** "Gemini writes the question, and fixed rules check it." **B:** "The model is busy right now, so fixed rules write the question." |
| 0:55–1:05 | **Family question** | Family phone: tap **TV or devices are on** | "Sami's mother answers with one tap." |
| 1:05–1:30 | **The suggestion changes** | Teacher page updates by itself, showing the new suggestion | "Her answer changes the plan. The agent searches its knowledge base and suggests one change: lower the TV sound. If she had said the room was quiet, that option would not be allowed." |
| 1:30–1:45 | **Teacher approves** | Approval inbox. Approve, then the family agrees, then start | "Nothing starts until the teacher approves and the family agrees. Either one can edit, refuse or stop." |
| 1:45–2:10 | **Scheduled check** | Tap **Next week: home improves**. The blue note says the review is due. Tap **Run the scheduled check** | "For the demo, we move one week ahead with simulated data. Nobody asked for a review. Once a day, a scheduled check looks for families who haven't replied, reviews that are due and trials that ended. Here we run it by hand, and it finds this one." |
| 2:10–2:30 | **Before and after** | Trial result card | "Home rose from 30 to 70 percent, and school stayed at 90. The agent suggests keeping the change, and it says other factors may have helped." |
| 2:30–2:45 | Close | Steps labelled "Scheduled check · Review date reached" | "Every step is on record. If the model is slow or unavailable, fixed rules finish the job. Washijah: one skill, both places." |

A step may show "Quota used up" or "Service error" before a second attempt succeeds. That is the backup model taking over. You can say: "The first model was busy, so the agent moved to a backup."

With Gemini, the agent may choose another allowed change after "TV is on". If it does, record again or change the line at 1:05 to match the screen.

## Before a live demo

1. Press **Restart demo** on https://washijah.vercel.app/demo. It only touches the fictional agent demo school and works once a minute. For a local database: `npm run demo:reset`.
2. Open https://washijah.vercel.app/demo in two separate browsers, one for each role, and switch both to English.
3. Do one full practice run, then reset again.
4. Gemini runs on the free plan, with a small daily limit for each model. Keep practice runs few on the recording day, and check the source label before you record. The demo school can use 60 model calls a day. After that, fixed rules take over.

## If the judges ask for more

- **"What if the family never answers?"** After the question appears, tap **Three days without a reply**, then **Run the scheduled check**. The agent continues without the answer.
- **"What if the AI fails?"** Start the local server with neither `SKILL_AGENT_MODEL` nor `GEMINI_API_KEY_DEV` set. The run finishes with the label "Rule-based fallback".
