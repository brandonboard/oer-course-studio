# Lab Builder (prototype)

Makes virtual labs for college courses: students run an experiment, record and graph data, answer questions and turn in a report. It stands alone. Nothing in the Course Studio links here, and this folder shares no files with it, so it can move to its own repository as it is (the AI key is the one thing they have in common, because both pages are on the same site and save it under the same name).

Open `labs/` for the builder. Students use `labs/lab.html`, which opens a lab from its link.

## Kinds of lab

| Kind | Students | Starter labs |
| --- | --- | --- |
| Experiment | change inputs, take readings with realistic scatter, fit lines | pendulum, Ohm's law, enzyme kinetics, titration, Beer's law, gas laws, supply and demand, loans |
| Change over time | run a model and read values from it | epidemic, blood glucose, repeated doses, fishery |
| Chance and sampling | draw random samples, chi-square | genetic crosses, sampling distributions |
| Identify an unknown | choose tests, rule out possibilities | minerals, bacteria |
| Decision case | make choices with consequences | tracing a claim to its source |
| Existing simulation | use another site's simulation inside this lab's instructions, table and report | PhET gravity |

## How it works

- **A lab is data, not code.** Its formulas are read by a small parser in `assets/lab-engine.js` that knows only arithmetic and a short list of functions, so an AI-written or shared lab can't run anything else.
- **Checked before sharing.** `check()` runs each lab at the ends and middle of every setting, for every sample, and lists formulas that fail, steps that lead nowhere and unknowns that can't be told apart. The instructor must also confirm the results and answers. Any change clears that.
- **No server.** The whole lab is compressed into the part of its link after `#`. Student work stays in the student's browser until they turn in a report.
- **Different answers for each student.** Labs can have numbered samples with hidden values. In the Canvas package, each question that depends on one becomes a question bank with a version per sample, and the quiz draws one.
- **Canvas package:** a page that opens the lab, a report assignment with a rubric, a quiz and an unpublished answer key.

## Limits

- Hidden values travel in the link, so a student with technical skill could find them. Don't use the quiz for high-stakes grades.
- Grades come from the Canvas quiz and the report. The lab itself doesn't send a score to Canvas.
- Changing a lab makes a new link; links already shared keep the old version.
- The models are simplified. Someone who teaches the subject should review a lab before students use it.
- PhET simulations are CC BY-NC 4.0 (since March 2026), so labs that use them are for noncommercial teaching, with credit.
