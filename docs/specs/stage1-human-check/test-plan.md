# Test plan: stage1-human-check

| AC        | Proof         | Trace in the system                                                                                               |
| --------- | ------------- | ----------------------------------------------------------------------------------------------------------------- |
| AC-01     | person        | Used recovery code; new resident; complaint taken and resolved, evidence ready. B4 to B6: none, the person's word |
| AC-02     | person        | Second complaint taken and resolved, by the spare executor                                                        |
| AC-03     | person        | Complaints sent, taken, resolved, moderated, reopened. What is heard: the person's word                           |
| AC-04     | person        | `files`                                                                                                           |
| AC-05     | person        | None                                                                                                              |
| AC-06     | agent, person | Tests of the repairs; the person repeats the failed step                                                          |
| AC-NFR-01 | automated     | Search of the record; `remove`; look from outside                                                                 |

E2E budget 0. No specialist pass: nothing new is opened. If product code changes: code review, affected tests and the complete set once. If not: no test run.
