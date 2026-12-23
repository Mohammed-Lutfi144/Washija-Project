# Pitch deck content

Twelve slides. File paths start from the `kit/` folder. Every number comes from `facts/METRICS.md`. The app is shown with fictional data.

**Check before you build the deck:** slides 10 and 12 are proposals. The team should confirm the business model, the pilot length and what you ask for.

---

## 1. Washijah

**On the slide**
- An AI agent that helps a skill learned at school appear at home
- Create AI Agents Championship · Best Societal AI Agent
- washijah.vercel.app/demo

**Visual:** `screenshots/en-phone/01-demo-entry.png` in a phone frame, with the white logo on pink

**Speaker notes**
Hello. We are the Internationals team, and this is Washijah. In special education, a child can learn a skill at school and still not use it at home. Our agent notices that difference. It asks the family one question, suggests one small change, and comes back later to check what happened. You can try it now on your own phone. The demo is public, it needs no password, and every name in it is fictional.

---

## 2. Two places, two halves of the picture

**On the slide**
- At school, Sami asks for help on his own
- At home, he doesn't
- His teacher and his mother each see only half

**Visual:** `screenshots/en-cards/gap-9-of-10-vs-3-of-10.png`

**Speaker notes**
Meet Sami. He is a fictional child, but his situation is familiar to many special education teachers. At school he asks for help on his own nine times out of ten. At home it is three out of ten. His teacher does not see the evenings. His mother does not see the classroom. So the gap can stay hidden. And when advice is sent home, it may not fit what is really happening there.

---

## 3. Who feels this gap

**On the slide**
- Children who must learn the same skill in two places
- Teachers who don't know what happens at home
- Families who want to help and aren't sure how

**Visual:** `screenshots/en-phone/09-family-question.png` beside `screenshots/en-phone/02-teacher-home.png`

**Speaker notes**
Three groups feel this gap. The child, who may need practice in both places. The teacher, who plans carefully but cannot see the living room. And the family, who want to help but do not always know what to change. We are not trying to replace any of them. We want to give the teacher and the family the same facts, and one clear next step they can both agree on.

---

## 4. Meet the agent

**On the slide**
- One goal: a skill used in one place also appears in the other
- It measures, asks, suggests and checks
- People make every decision that affects the child

**Visual:** `screenshots/en-phone/11-agent-thinking-after-answer.png`

**Speaker notes**
This is the Skill Generalization Agent. "Generalization" means using a skill in a new place, not only where you learned it. The teacher picks one skill and a goal. From then on, the agent follows the numbers from school and home. When there is a real gap, it looks for a possible reason and suggests one change. It never starts anything with the child by itself. The teacher and the family decide.

---

## 5. How it works

**On the slide**
- An event starts it, not a chat message
- It gathers facts, decides, then asks for approval
- It returns after the trial to measure the result

**Visual:** `diagrams/agent-loop.png` (full width)

**Speaker notes**
Here is the full loop. An event wakes the agent, for example a new observation. It uses its tools to read this week's numbers and remember past trials. Then it decides: wait, ask, suggest, or hand over to the teacher. If it suggests a change, the teacher approves first and the family second. The trial runs for a week. A daily check then finds that the review is due, and the agent compares before and after.

---

## 6. One question changes the plan

**On the slide**
- The family answers with one tap: "TV or devices are on"
- The agent suggests one change: lower the sound
- If they say "quiet", that option is removed

**Visual:** three phones in a row: `screenshots/en-phone/09-family-question.png`, `screenshots/en-phone/12-agent-steps-suggestion.png`, `screenshots/en-phone/13-suggestion-after-answer.png`. For a live clip, use `recordings/en-agent-timeline.mp4`

**Speaker notes**
This is the moment to watch. The agent does not guess why the gap exists. It asks. Sami's mother taps one button: the TV is on. That answer starts a new run. The agent searches its knowledge base and drafts one change, to lower the sound during play. If she had said the room was quiet, the agent would not be allowed to suggest that. You can see every step it took, on the teacher's screen.

---

## 7. An agent, not a chatbot

**On the slide**
- Starts by itself, and checks once a day with no page open
- Uses nine tools and remembers past trials
- Knows when to wait, and when to stop

**Visual:** `diagrams/tools.png`, or `screenshots/en-phone/20-scheduled-check-steps.png`

**Speaker notes**
A chatbot waits for you to type. This agent starts from events and from the calendar. It has a goal, nine tools and a memory. It chooses between different actions, and sometimes the right action is to do nothing. If there is too little data, it waits. If two suggestions are rejected in one week, it stops and leaves the decision to the teacher. After a trial, it comes back on its own to check the result.

---

## 8. Safe by design

**On the slide**
- No trial starts without the teacher and the family
- Families see only their child, teachers only their students
- Signs of serious concern go to the teacher, not to the model

**Visual:** `diagrams/guardrails.png`

**Speaker notes**
We work with children, so safety comes first. The database itself blocks a trial that does not have both approvals. Each family sees only their own child. The AI model receives totals and short notes, and the child's registered name is removed first. If a note looks like an instruction to the AI, we hold it back. If a note shows signs of serious concern, the agent stops and tells the teacher. It never gives a diagnosis.

---

## 9. What we tested

**On the slide**
- 25 of 25 test scenarios passed with real Gemini
- 5 of 5 full journeys in a row on the live site
- 292 of 292 database access checks passed

**Visual:** three large numbers. Small print: "Fictional data, 23 December 2026. Not yet used in a real school."

**Speaker notes**
We tested the agent with twenty-five scenarios that we wrote ourselves, including attacks, missing data and a model that fails. All of them passed. We ran the full journey five times in a row on the live site, in Arabic and English. We also ran two hundred and ninety-two checks on who can see what. One thing is important to say clearly. All of this used fictional data. We have not measured the effect on real children yet.

---

## 10. From demo to one school

**On the slide**
- Next: a special education teacher reviews our rules
- Then: a small pilot with one school
- Proposed model: the school subscribes, families use it free

**Visual:** simple three-step line: Review → Pilot → Decide. Optional: `screenshots/platform/01-family-today-report.png`, to show the platform behind the agent

**Speaker notes**
Our next step is not more features. First, a special education teacher will review our skills, limits and wording. The review form is ready. Then we want a small pilot with one school. We will measure three things: do teachers record, do families reply, and do both find the suggestions useful. Our proposed model is a yearly subscription paid by the school or centre, and free for families. We will set the price after the pilot.

---

## 11. The team

**On the slide**
- Mohammed Basif, team lead and developer
- Ali Hassaan, idea owner and developer
- Abdullah Bin Kuhail, tester

**Visual:** three photos, if the team wants to use them

**Speaker notes**
We are three people. Mohammed Basif leads the team and develops the product. Ali Hassaan had the idea and develops it with him. Abdullah Bin Kuhail tests it. Washijah began as a platform that connects teachers and families through a daily report and a home activity. The agent is the next step on that platform. So it already has a place to live, with accounts, roles and an Android app that opens the same site.

---

## 12. One skill, both places

**On the slide**
- We are looking for one pilot school
- And a special education expert to review with us
- Try it: washijah.vercel.app/demo

**Visual:** `screenshots/en-cards/result-before-after.png` (keep the "Simulated data" label visible), and a QR code to the demo

**Speaker notes**
Washijah helps a teacher and a family work on the same skill, with the same facts. The agent does the watching, the counting and the reminding. People make the decisions. We are asking for two things: one school that will try it with us, and a special education expert who will tell us what to fix. Please open the demo and play both roles, the teacher and the mother. Thank you.
