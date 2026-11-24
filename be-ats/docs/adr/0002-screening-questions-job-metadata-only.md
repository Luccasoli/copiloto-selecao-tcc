# Screening Questions are optional Job form fields; answers deferred

**Status:** superseded by [ADR 0006](./0006-screening-answers-and-knockout-at-create.md)

The Candidate Form may include zero or more Screening Questions (`free_text` or `single_choice`, including eliminatory options). Screening Questions are **not** required for Job open completeness. An earlier increment enriched the form shape while deferring answer collection at Application create; ADR 0006 records that answers are now required and that eliminatory failure persists a knockout-rejected Application at create.
