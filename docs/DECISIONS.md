# Decisions

**The model reads and writes, code decides.** Which step comes next, how much is paid and who may approve it never come
from a model.

**An approval belongs to one exact amount.** Change the amount and the old approval no longer counts. The person who asked
for a payment cannot approve it.

**A payment has a key made from the run and the step.** A retry sends the same key, so the other system pays once.

**A prompt version never changes.** A new text is a new version, and it goes live only after it does at least as well on
today's questions as the one in use.

**The home is an ordinary dashboard.** Earlier versions drew one payment as a strip and as a ring. People had to learn the
picture first. Columns by day, a list and a card with the decision need no explanation.

**A weekend without runs has no column.** The office is closed then, and an empty place looked like missing data. A weekend
day with a run is shown.

**A list keeps what you chose beside it.** A payment, a run and a tool open in the panel on the right, so nobody loses
their place in the list. The full history of a run has its own page, one press away.

**Slack shows approvals, it does not keep them.** The worker compares the open requests with the messages it has sent and
brings Slack in line. So it does not matter where a decision was made, and when Slack is away nothing is lost.
