# Architecture

## Agent

```mermaid
flowchart LR
  subgraph Triggers
    T1[New observation]
    T2[Family's answer]
    T3[Suggestion rejected]
    T4[Daily scheduled check]
    T5[Teacher's request]
  end
  subgraph Agent["Agent run (server)"]
    G[Authorize, deduplicate, rate limit]
    R[Read totals and memory]
    C[Calculate gap and scan notes]
    D{Next step?}
    K[Search knowledge]
    M[One structured model call]
    V[Check output]
    F[Rule-based fallback]
  end
  T1 & T2 & T3 & T4 & T5 --> G --> R --> C --> D
  D -->|Not enough data or small gap| W[Wait]
  D -->|Concern or no safe option| H[Hand to teacher]
  D -->|Review due| O[Compare before and after]
  D -->|Context unknown| M
  D -->|Context known| K --> M
  M --> V
  V -->|Rejected once| M
  V -->|Rejected twice| F
  M -->|Timeout, quota or error| F
  V -->|Question| Q[Family answers]
  F -->|Question| Q
  V -->|Plan| A[Teacher approves]
  F -->|Plan| A
  A --> P[Family approves] --> S[Trial week] --> T4
  Q -.->|No reply for 3 days| T4
  Q --> T2
  A -->|Reject| T3
  P -->|Reject| T3
```

The model has one job in each run: propose a question or a plan. Code decides which options are allowed, does the arithmetic and checks the output.

## Limits

| Limit | Value |
|---|---|
| Steps in a run | 12 |
| Model calls in a run | 2, plus 1 when the backup model is also busy |
| Time for one call | 5 s |
| Time for the model in one run | 10 s |
| Runs per user per minute | 8 |
| Model calls for the public demo school | 60 a day, then fixed rules |
| Public demo restart | Once a minute, and once a day by itself |
| Scheduled check | Once a day, 3 runs at a time, stops before the 300 s function limit |

## Data

```mermaid
erDiagram
  STUDENTS ||--o{ STUDENT_SKILLS : has
  STUDENTS ||--o{ GUARDIAN_LINKS : "linked to family"
  STUDENT_SKILLS ||--o{ SKILL_OBSERVATIONS : "measured by"
  STUDENT_SKILLS ||--o{ AGENT_RUNS : "analysed in"
  AGENT_RUNS ||--o| INTERVENTION_PLANS : proposes
  AGENT_RUNS {
    text trigger
    text due
    text status
    text source
    jsonb question
    text answer
    jsonb steps
    jsonb metrics
  }
  INTERVENTION_PLANS {
    text status
    int version
    text change
    jsonb baseline
    jsonb outcome
  }
  STUDENT_SKILLS {
    text skill_key
    text definition
    int goal_percent
    text school_place
    text home_place
  }
  SKILL_OBSERVATIONS {
    text environment
    int opportunities
    int independent
    int prompted
  }
```

## Who can see what

| Data | Teacher of the child | Child's family | Others |
|---|---|---|---|
| Raw observations | Their own only | Their own only | No |
| School and home totals | Yes | Yes | No |
| Agent steps | Yes | No | No |
| Question | Yes | Yes | No |
| Draft plan | Yes | No | No |
| Approved plan and result | Yes | Yes | No |

## Stack

Next.js, Supabase (Postgres with row-level security) and Gemini. A run starts after the response is sent, so saving never waits for the model. Open pages poll a small endpoint to show new steps.
