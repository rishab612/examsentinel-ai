# Operating an assessment

## Organization administrators

Use a distinct organization ID for each workspace. Register the first administrator, complete the one-use email verification and configure an accessible accent color and retention window in Settings. The color applies to primary workspace controls. Recheck contrast after changes. New retention values apply to new attempts.

**People** issues seven-day invitations with a role and optional department. Reissuing invalidates the old link. Disabling a member ends their login sessions. Do not send an activation link to a different identity. In local mode the issuer has access to the link and must hand it over privately. SMTP delivery is required for the hosted profile.

**Account** lists active devices, revokes other sessions, enables an authenticator app and manages passkeys. Save a recovery plan before enabling two-factor verification. The authenticator code follows the password. A verified passkey is a separate sign-in route. Six failed password attempts lock password sign-in for fifteen minutes. Reset links expire after thirty minutes, revoke existing sessions and remove passkeys. An enabled authenticator remains required after a reset.

**Support** receives requests for technical issues, access, accommodations, correction, deletion, appeals and billing. Verify the requester by an independent channel, investigate, fulfill any approved change under your institutional process, then enter the decision. Responding closes the conversation. A response alone does not delete records or change a score.

## Authors and examiners

Create questions with a section, topic, difficulty, point value and explanation or rubric. Use distinct options. Multiple-choice keys are selected by exact option text, one per line. Numeric tolerance includes both endpoints. Fill-in answers ignore case and outer whitespace. Written, scenario, code, SQL, case study, test case and defect report responses need an examiner. Unanswered responses receive zero.

The bank export contains answer keys. Restrict access accordingly. CSV and Excel imports use the question template column order. Use a vertical bar between choices or correct options. Use up to 200 records and 1 MB. Avoid vertical bars in options. Formulas and macros are unsupported. CSV/Excel interchange covers basic content fields only. Re-enter language restrictions and hidden code tests separately. Review imported text and keys before approval. The duplicate guard compares normalized prompt text.

Approve an item before including it in a published exam. Revising a question produces a separate draft. Versions already on an exam stay selected until changed. Review date windows in local time. A blank end permits the full individual duration. A hard close overrides extra time and pauses. A pool size of zero includes the full selection. Partial multiple-choice credit subtracts wrong selections from correct selections, floors at zero and divides by the correct count. Incorrect attempted items with no credit lose the configured penalty. The total cannot fall below zero.

Use Preview to inspect versions. Publish an immutable snapshot, then assign a candidate, proctor and extra minutes. Archived exams prevent fresh starts. Running attempts keep their own snapshot. Assignments refer to a particular version. A new revision does not move existing assignments.

**Results** shows sealed attempts. Enter bounded marks and explanatory feedback, then save. On a configured runner, hidden test outcomes give a suggested score for the examiner. The examiner must record the marks. Resolve Ultra review before publication. The administrator publishes marks and keys when the candidate has exhausted retakes, the window has closed or the exam is archived. Avoid key reuse in later assessments. Released marks are locked in this build. Appeals go to Support for manual handling.

## Candidates

Activate your invitation and retain your organization ID. Use a current desktop Chrome browser, a stable connection, a power supply and a private environment. Use the public system check to inspect support without activating hardware. If the monitoring setup is unsuitable, request an alternative before starting. On Advanced and Ultra, an authorized person must perform a manual identity check first.

Review the instructions, monitoring and evidence notice. Basic uses browser signals. Higher modes require camera, microphone and entire-screen sharing. Close private windows first. Choose the full monitor when prompted. Face detection during calibration requires even lighting and a centered face. Speak briefly during the audio check. Monitoring can generate inaccurate signals, which require human interpretation.

Watch the timer and save status. An answer is committed only after acknowledgement. Keep the same tab open if the connection drops. Resume through My exams after a refresh, and reconnect hardware explicitly. When another window has changed the same answer, reconcile the draft before continuing. Losing a device does not automatically invalidate the assessment. Use Help for technical support. Request a pause from an authorized proctor if necessary. The timer runs until the server confirms the pause.

Confirm submission, wait for a receipt and save the reference. Do not close the browser while unsaved drafts remain. Open published reports in Results. Passing certificates include the candidate name, assessment and date. Anyone with the verification link can see those details. Share only intentionally.

## Proctors and auditors

Open Supervision. A proctor sees assigned sessions. An administrator can inspect the organization. An auditor can read authorized timelines and recordings without intervening. For Advanced and Ultra, independently verify identity under the approved institutional procedure and record the method without entering ID numbers or photographs.

Use **Inspect session** for details. **View live streams** requests an authenticated connection to the candidate’s live camera and screen. Authorized audio is muted initially. Use the media controls to listen where permitted. The signaling relay supports one primary viewer at a time. A new viewer replaces the previous viewer. A paused exam retains its disclosed monitoring.

Ultra participants can choose **Secondary camera**, generate a two-minute link and scan the QR code with a separate device. Both devices need access to the same HTTPS origin. The phone requests explicit consent and camera permission. Replacing the code invalidates the previous mobile grant. The secondary camera is live only. Allow an alternative without it.

Use chat for private instructions. Enter a reason for warnings, notes, bookmarks, escalation, pauses, resumption and termination. Termination seals saved answers. Review the timeline independently of marks. Select an event time or a segment to inspect camera and screen evidence. Each segment has its own playback controls. Record a disposition and comment. Resolve all outstanding signals before Ultra sign-off. Review corrections append history. Technical events cannot be confirmed as violations.

Priority uses accumulated signal weights and human review. Context contributes one base point, review signals two, scaled by supplied confidence and a bounded duration factor. Positive totals below two are low, two to below six moderate and six or more high. A confirmed incident receives human-review priority. Technical and dismissed events add no points. No value estimates the probability of cheating. Verify circumstances and accommodations before any decision.

## Platform operations

Provision the operator only from the server console with `python -m backend.admin create-platform operator@example.org`, substituting a real operator address. The command prompts twice without echoing the password. Sign into **platform-ops**. Use Platform to inspect organization status, suspend or restore access, and close or reopen sales requests. Use Audit log to inspect control-plane activity. The role does not grant routine access to candidate answers.
